const Cart = require('../models/Cart');
const { responseHelper } = require('../utils/helpers/response-helper');
const logger = require('../utils/logger/app-logger');

const cartController = {
  getCart: async (req, res) => {
    try {
      const userId = req.user.id;
      
      const cart = await Cart.getCartWithItems(userId);

      responseHelper.success(res, {
        cart
      });

    } catch (error) {
      logger.error('Get cart error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  addToCart: async (req, res) => {
    try {
      const userId = req.user.id;
      const { variantId, quantity = 1 } = req.body;

      if (!variantId) {
        return responseHelper.error(res, 'Variant ID is required', 400);
      }

      const cart = await Cart.addItem(userId, variantId, quantity);

      responseHelper.success(res, {
        message: 'Item added to cart successfully',
        cart
      });

    } catch (error) {
      logger.error('Add to cart error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  updateCartItem: async (req, res) => {
    try {
      const userId = req.user.id;
      const { variantId } = req.params;
      const { quantity } = req.body;

      if (!quantity || quantity < 0) {
        return responseHelper.error(res, 'Valid quantity is required', 400);
      }

      await Cart.updateItemQuantity(userId, parseInt(variantId), quantity);
      
      const cart = await Cart.getCartWithItems(userId);

      responseHelper.success(res, {
        message: 'Cart item updated successfully',
        cart
      });

    } catch (error) {
      logger.error('Update cart item error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  removeFromCart: async (req, res) => {
    try {
      const userId = req.user.id;
      const { variantId } = req.params;

      await Cart.removeItem(userId, parseInt(variantId));
      
      const cart = await Cart.getCartWithItems(userId);

      responseHelper.success(res, {
        message: 'Item removed from cart successfully',
        cart
      });

    } catch (error) {
      logger.error('Remove from cart error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  clearCart: async (req, res) => {
    try {
      const userId = req.user.id;

      await Cart.clearCart(userId);

      responseHelper.success(res, {
        message: 'Cart cleared successfully',
        cart: {
          items: [],
          totalItems: 0,
          subtotal: 0
        }
      });

    } catch (error) {
      logger.error('Clear cart error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getCartSummary: async (req, res) => {
    try {
      const userId = req.user.id;

      const summary = await Cart.getCartSummary(userId);

      responseHelper.success(res, {
        summary
      });

    } catch (error) {
      logger.error('Get cart summary error:', error);
      responseHelper.error(res, error.message, 500);
    }
  }
};

module.exports = cartController;