const Order = require('../../models/Order');
const Cart = require('../../models/Cart');
const logger = require('../../utils/logger/app-logger');

class OrderService {
  static async createOrder(orderData) {
    try {
      const { userId, shippingAddressId, paymentMethod, notes } = orderData;

      // Get cart items
      const cart = await Cart.getCartWithItems(userId);
      if (!cart.items || cart.items.length === 0) {
        throw new Error('Cart is empty');
      }

      // Validate stock availability
      await this.validateStockAvailability(cart.items);

      // Calculate order totals
      const totals = await this.calculateOrderTotals(cart.items);

      const orderPayload = {
        UserID: userId,
        TotalAmount: totals.subtotal,
        DiscountAmount: totals.discountAmount,
        TaxAmount: totals.taxAmount,
        ShippingAmount: totals.shippingAmount,
        FinalAmount: totals.total,
        PaymentMethod: paymentMethod,
        ShippingAddressID: shippingAddressId,
        Notes: notes,
        items: cart.items.map(item => ({
          VariantID: item.VariantID,
          Quantity: item.Quantity,
          UnitPrice: item.UnitPrice,
          TotalPrice: item.TotalPrice
        }))
      };

      const order = await Order.create(orderPayload);

      // Clear cart after successful order creation
      await Cart.clearCart(userId);

      logger.info(`OrderService - Order created: ${order.OrderNumber} for user ${userId}`);
      
      return order;
    } catch (error) {
      logger.error('OrderService - Create order error:', error);
      throw error;
    }
  }

  static async validateStockAvailability(cartItems) {
    try {
      for (const item of cartItems) {
        // This would typically check actual stock in database
        // For now, basic validation
        if (item.Quantity > item.StockQuantity) {
          throw new Error(`Insufficient stock for ${item.Title}. Available: ${item.StockQuantity}, Requested: ${item.Quantity}`);
        }
      }
    } catch (error) {
      logger.error('OrderService - Stock validation error:', error);
      throw error;
    }
  }

  static async calculateOrderTotals(cartItems) {
    try {
      const subtotal = cartItems.reduce((total, item) => total + item.TotalPrice, 0);
      
      const taxRate = 0.1; // 10%
      const taxAmount = subtotal * taxRate;
      
      const shippingAmount = subtotal > 50 ? 0 : 5; // Free shipping over $50
      const discountAmount = 0; // Could apply discounts here
      
      const total = subtotal + taxAmount + shippingAmount - discountAmount;

      return {
        subtotal: Math.round(subtotal * 100) / 100,
        taxAmount: Math.round(taxAmount * 100) / 100,
        shippingAmount: Math.round(shippingAmount * 100) / 100,
        discountAmount: Math.round(discountAmount * 100) / 100,
        total: Math.round(total * 100) / 100
      };
    } catch (error) {
      logger.error('OrderService - Calculate totals error:', error);
      throw error;
    }
  }

  static async getUserOrders(userId, pagination) {
    try {
      const { page, limit } = pagination;
      const orders = await Order.findByUserId(userId, page, limit);
      
      // Get order details for each order
      const ordersWithDetails = await Promise.all(
        orders.map(async (order) => {
          const items = await Order.getOrderItems(order.OrderID);
          return {
            ...order,
            items
          };
        })
      );

      const totalCount = await Order.getUserOrderCount(userId);

      return {
        orders: ordersWithDetails,
        pagination: {
          page,
          limit,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limit)
        }
      };
    } catch (error) {
      logger.error('OrderService - Get user orders error:', error);
      throw error;
    }
  }

  static async getOrderDetails(orderId, userId) {
    try {
      const order = await Order.findById(orderId);
      if (!order) {
        throw new Error('Order not found');
      }

      // Check ownership (unless admin)
      if (order.UserID !== userId) {
        throw new Error('Access denied');
      }

      const items = await Order.getOrderItems(orderId);
      const history = await Order.getOrderStatusHistory(orderId);

      return {
        ...order,
        items,
        history
      };
    } catch (error) {
      logger.error('OrderService - Get order details error:', error);
      throw error;
    }
  }

  static async updateOrderStatus(orderId, newStatus, changedBy, notes = '') {
    try {
      const validStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
      if (!validStatuses.includes(newStatus)) {
        throw new Error('Invalid order status');
      }

      const result = await Order.updateStatus(orderId, newStatus, changedBy, notes);
      
      logger.info(`OrderService - Order status updated: ${orderId} -> ${newStatus}`);
      
      return result;
    } catch (error) {
      logger.error('OrderService - Update order status error:', error);
      throw error;
    }
  }

  static async getOrderStatistics(userId) {
    try {
      const stats = await Order.getOrderStats(userId);
      return stats;
    } catch (error) {
      logger.error('OrderService - Get order statistics error:', error);
      throw error;
    }
  }
}

module.exports = OrderService;