const asyncHandler = require('../middleware/error/async-handler');
const salesAnalyticsService = require('../services/analytics/sales-analytics.service');
const userAnalyticsService = require('../services/analytics/user-analytics.service');
const inventoryAnalyticsService = require('../services/analytics/inventory-analytics.service');

// @desc    Get sales analytics
// @route   GET /api/analytics/sales
// @access  Private/Admin
exports.getSalesAnalytics = asyncHandler(async (req, res, next) => {
  const { 
    startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
    endDate = new Date(),
    period = 'day'
  } = req.query;

  const [overview, byPeriod, topBooks, byCategory, forecast] = await Promise.all([
    salesAnalyticsService.getSalesOverview(startDate, endDate),
    salesAnalyticsService.getSalesByTimePeriod(startDate, endDate, period),
    salesAnalyticsService.getTopSellingBooks(startDate, endDate),
    salesAnalyticsService.getSalesByCategory(startDate, endDate),
    salesAnalyticsService.getRevenueForecast()
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      overview,
      byPeriod,
      topBooks,
      byCategory,
      forecast
    }
  });
});

// @desc    Get user analytics
// @route   GET /api/analytics/users
// @access  Private/Admin
exports.getUserAnalytics = asyncHandler(async (req, res, next) => {
  const { 
    startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    endDate = new Date()
  } = req.query;

  const userAnalytics = await salesAnalyticsService.getUserAnalytics(startDate, endDate);

  res.status(200).json({
    status: 'success',
    data: userAnalytics
  });
});

// @desc    Get inventory analytics
// @route   GET /api/analytics/inventory
// @access  Private/Admin
exports.getInventoryAnalytics = asyncHandler(async (req, res, next) => {
  const inventoryAnalytics = await inventoryAnalyticsService.getInventoryAnalytics();

  res.status(200).json({
    status: 'success',
    data: inventoryAnalytics
  });
});

// @desc    Get book analytics
// @route   GET /api/analytics/books
// @access  Private/Admin
exports.getBookAnalytics = asyncHandler(async (req, res, next) => {
  const { 
    startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    endDate = new Date()
  } = req.query;

  const bookAnalytics = await salesAnalyticsService.getTopSellingBooks(startDate, endDate, 20);

  res.status(200).json({
    status: 'success',
    data: bookAnalytics
  });
});