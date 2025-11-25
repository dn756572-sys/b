const Cart = require('../../models/Cart');
const Book = require('../../models/Book');
const logger = require('../../utils/logger/app-logger');

class CartService {
  static async getCart(userId) {
    try {
      const cart = await Cart.getCartWithItems(userId);
      return cart;
    } catch (error) {
      logger.error('CartService - Get cart error:', error);
      throw error;
    }
  }

  static async addToCart(userId, variantId, quantity) {
    try {
      // Validate variant availability
      const variant = await this.validateVariant(variantId, quantity);
      
      const cart = await Cart.addItem(userId, variantId, quantity);
      
      logger.info(`CartService - Item added to cart: User ${userId}, Variant ${variantId}, Quantity ${quantity}`);
      
      return cart;
    } catch (error) {
      logger.error('CartService - Add to cart error:', error);
      throw error;
    }
  }

  static async updateCartItem(userId, variantId, quantity) {
    try {
      if (quantity > 0) {
        // Validate variant availability for new quantity
        await this.validateVariant(variantId, quantity);
      }

      await Cart.updateItemQuantity(userId, variantId, quantity);
      
      const cart = await Cart.getCartWithItems(userId);
      
      logger.info(`CartService - Cart item updated: User ${userId}, Variant ${variantId}, Quantity ${quantity}`);
      
      return cart;
    } catch (error) {
      logger.error('CartService - Update cart item error:', error);
      throw error;
    }
  }

  static async removeFromCart(userId, variantId) {
    try {
      await Cart.removeItem(userId, variantId);
      
      const cart = await Cart.getCartWithItems(userId);
      
      logger.info(`CartService - Item removed from cart: User ${userId}, Variant ${variantId}`);
      
      return cart;
    } catch (error) {
      logger.error('CartService - Remove from cart error:', error);
      throw error;
    }
  }

  static async clearCart(userId) {
    try {
      await Cart.clearCart(userId);
      
      logger.info(`CartService - Cart cleared: User ${userId}`);
      
      return {
        items: [],
        totalItems: 0,
        subtotal: 0
      };
    } catch (error) {
      logger.error('CartService - Clear cart error:', error);
      throw error;
    }
  }

  static async validateVariant(variantId, quantity) {
    try {
      // This would typically check variant availability in database
      // For now, return mock validation
      if (quantity > 10) {
        throw new Error('Requested quantity exceeds available stock');
      }
      
      return { available: true };
    } catch (error) {
      logger.error('CartService - Validate variant error:', error);
      throw error;
    }
  }

  static async calculateCartTotals(cartItems) {
    try {
      const subtotal = cartItems.reduce((total, item) => {
        return total + (item.UnitPrice * item.Quantity);
      }, 0);

      const taxRate = 0.1; // 10%
      const taxAmount = subtotal * taxRate;
      
      const shippingThreshold = 50; // Free shipping over $50
      const shippingAmount = subtotal >= shippingThreshold ? 0 : 5;

      const total = subtotal + taxAmount + shippingAmount;

      return {
        subtotal: Math.round(subtotal * 100) / 100,
        taxAmount: Math.round(taxAmount * 100) / 100,
        shippingAmount: Math.round(shippingAmount * 100) / 100,
        total: Math.round(total * 100) / 100
      };
    } catch (error) {
      logger.error('CartService - Calculate totals error:', error);
      throw error;
    }
  }
}

module.exports = CartService;