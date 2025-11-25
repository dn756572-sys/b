const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const bookRoutes = require('./book.routes');
const cartRoutes = require('./cart.routes');
const orderRoutes = require('./order.routes');
const userRoutes = require('./user.routes');
const databaseRoutes = require('./database.routes'); // Thêm dòng này

// Health check endpoint
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'University Bookstore API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    database: 'SQL Server',
    version: '1.0.0'
  });
});

// API routes
router.use('/auth', authRoutes);
router.use('/books', bookRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/users', userRoutes);
router.use('/database', databaseRoutes); // Thêm dòng này

// 404 handler for API routes
router.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API route not found: ${req.originalUrl}`,
    availableRoutes: [
      'GET /api/health',
      'GET /api/database/test-connection',
      'GET /api/database/check-data',
      'GET /api/database/test-relationships', 
      'GET /api/database/test-crud'
    ]
  });
});

module.exports = router;