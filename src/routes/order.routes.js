const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const authenticate = require('../middleware/auth/authenticate');
const { authorizeAdmin } = require('../middleware/auth/authorize');
const asyncHandler = require('../middleware/error/async-handler');

// All order routes require authentication
router.use(authenticate);

router.post('/', asyncHandler(orderController.createOrder));
router.get('/', asyncHandler(orderController.getUserOrders));
router.get('/stats', asyncHandler(orderController.getOrderStats));
router.get('/:id', asyncHandler(orderController.getOrderById));
router.put('/:id/cancel', asyncHandler(orderController.cancelOrder));

// Admin only routes
router.put('/:id/status', authorizeAdmin, asyncHandler(orderController.updateOrderStatus));

module.exports = router;