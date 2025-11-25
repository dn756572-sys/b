const Order = require('../models/Order');
const Cart = require('../models/Cart');
const { responseHelper } = require('../utils/helpers/response-helper');
const { paginationHelper } = require('../utils/helpers/pagination-helper');
const logger = require('../utils/logger/app-logger');

const orderController = {
  createOrder: async (req, res) => {
    try {
      const userId = req.user.id;
      const { shippingAddressId, paymentMethod, notes } = req.body;

      // Get cart items
      const cart = await Cart.getCartWithItems(userId);
      if (!cart.items || cart.items.length === 0) {
        return responseHelper.error(res, 'Cart is empty', 400);
      }

      // Calculate totals
      const subtotal = cart.subtotal;
      const taxAmount = subtotal * 0.1; // 10% tax
      const shippingAmount = 5.00; // Fixed shipping for now
      const discountAmount = 0; // Could be calculated from discounts
      const finalAmount = subtotal + taxAmount + shippingAmount - discountAmount;

      const orderData = {
        UserID: userId,
        TotalAmount: subtotal,
        DiscountAmount: discountAmount,
        TaxAmount: taxAmount,
        ShippingAmount: shippingAmount,
        FinalAmount: finalAmount,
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

      const order = await Order.create(orderData);

      // Clear cart after successful order
      await Cart.clearCart(userId);

      responseHelper.success(res, {
        message: 'Order created successfully',
        order
      }, 201);

    } catch (error) {
      logger.error('Create order error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getUserOrders: async (req, res) => {
    try {
      const userId = req.user.id;
      const { page = 1, limit = 10 } = req.query;
      
      const orders = await Order.findByUserId(userId, parseInt(page), parseInt(limit));
      
      const totalCount = await Order.getUserOrderCount(userId);
      const pagination = paginationHelper(parseInt(page), parseInt(limit), totalCount);

      responseHelper.success(res, {
        orders,
        pagination
      });

    } catch (error) {
      logger.error('Get user orders error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getOrderById: async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      
      const order = await Order.findById(parseInt(id));
      if (!order) {
        return responseHelper.error(res, 'Order not found', 404);
      }

      // Check if user owns this order
      if (order.UserID !== userId && req.user.role !== 'Admin') {
        return responseHelper.error(res, 'Access denied', 403);
      }

      const orderItems = await Order.getOrderItems(parseInt(id));
      const orderHistory = await Order.getOrderStatusHistory(parseInt(id));

      responseHelper.success(res, {
        order: {
          ...order,
          items: orderItems,
          history: orderHistory
        }
      });

    } catch (error) {
      logger.error('Get order by ID error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  updateOrderStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;
      const changedBy = req.user.id;

      const validStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
      if (!validStatuses.includes(status)) {
        return responseHelper.error(res, 'Invalid status', 400);
      }

      const result = await Order.updateStatus(parseInt(id), status, changedBy, notes);

      responseHelper.success(res, {
        message: 'Order status updated successfully',
        ...result
      });

    } catch (error) {
      logger.error('Update order status error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  cancelOrder: async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.id;
      const { reason } = req.body;

      const order = await Order.findById(parseInt(id));
      if (!order) {
        return responseHelper.error(res, 'Order not found', 404);
      }

      if (order.UserID !== userId) {
        return responseHelper.error(res, 'Access denied', 403);
      }

      // Check if order can be cancelled
      if (!['Pending', 'Confirmed'].includes(order.OrderStatus)) {
        return responseHelper.error(res, 'Order cannot be cancelled at this stage', 400);
      }

      const result = await Order.updateStatus(parseInt(id), 'Cancelled', userId, `Cancelled by user: ${reason}`);

      responseHelper.success(res, {
        message: 'Order cancelled successfully',
        ...result
      });

    } catch (error) {
      logger.error('Cancel order error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getOrderStats: async (req, res) => {
    try {
      const userId = req.user.id;
      
      const stats = await Order.getOrderStats(userId);

      responseHelper.success(res, {
        stats
      });

    } catch (error) {
      logger.error('Get order stats error:', error);
      responseHelper.error(res, error.message, 500);
    }
  }
};

module.exports = orderController;