const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cart.controller');
const authenticate = require('../middleware/auth/authenticate');
const asyncHandler = require('../middleware/error/async-handler');

// All cart routes require authentication
router.use(authenticate);

router.get('/', asyncHandler(cartController.getCart));
router.post('/add', asyncHandler(cartController.addToCart));
router.put('/item/:variantId', asyncHandler(cartController.updateCartItem));
router.delete('/item/:variantId', asyncHandler(cartController.removeFromCart));
router.delete('/clear', asyncHandler(cartController.clearCart));
router.get('/summary', asyncHandler(cartController.getCartSummary));

module.exports = router;