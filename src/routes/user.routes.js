const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const authenticate = require('../middleware/auth/authenticate');
const { authorizeAdmin } = require('../middleware/auth/authorize');
const asyncHandler = require('../middleware/error/async-handler');

// Protected routes
router.use(authenticate);

router.get('/profile', asyncHandler(userController.getProfile));
router.put('/profile', asyncHandler(userController.updateProfile));

// Admin only routes
router.get('/', authorizeAdmin, asyncHandler(userController.getAllUsers));
router.get('/:id', authorizeAdmin, asyncHandler(userController.getUserById));
router.put('/:id/status', authorizeAdmin, asyncHandler(userController.updateUserStatus));

module.exports = router;