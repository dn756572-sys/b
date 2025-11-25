const asyncHandler = require('../middleware/error/async-handler');
const userService = require('../services/user/user.service');
const responseHelper = require('../utils/helpers/response-helper');

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
exports.getUserProfile = asyncHandler(async (req, res, next) => {
  const user = await userService.getUserProfile(req.user.id);

  res.status(200).json({
    status: 'success',
    data: {
      user
    }
  });
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
exports.updateUserProfile = asyncHandler(async (req, res, next) => {
  const user = await userService.updateUserProfile(req.user.id, req.body);

  res.status(200).json({
    status: 'success',
    message: 'Profile updated successfully',
    data: {
      user
    }
  });
});

// @desc    Get user stats
// @route   GET /api/users/stats
// @access  Private
exports.getUserStats = asyncHandler(async (req, res, next) => {
  const stats = await userService.getUserStats(req.user.id);

  res.status(200).json({
    status: 'success',
    data: stats
  });
});

// @desc    Search users (Admin only)
// @route   GET /api/users
// @access  Private/Admin
exports.searchUsers = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 10, ...filters } = req.query;

  const result = await userService.searchUsers(filters, parseInt(page), parseInt(limit));

  res.status(200).json({
    status: 'success',
    data: result
  });
});

// @desc    Deactivate user (Admin only)
// @route   PUT /api/users/:id/deactivate
// @access  Private/Admin
exports.deactivateUser = asyncHandler(async (req, res, next) => {
  const { reason } = req.body;

  const user = await userService.deactivateUser(req.params.id, req.user.id, reason);

  res.status(200).json({
    status: 'success',
    message: 'User deactivated successfully',
    data: {
      user
    }
  });
});

// @desc    Activate user (Admin only)
// @route   PUT /api/users/:id/activate
// @access  Private/Admin
exports.activateUser = asyncHandler(async (req, res, next) => {
  const user = await userService.activateUser(req.params.id, req.user.id);

  res.status(200).json({
    status: 'success',
    message: 'User activated successfully',
    data: {
      user
    }
  });
});