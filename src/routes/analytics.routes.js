const express = require('express');
const {
  getSalesAnalytics,
  getUserAnalytics,
  getInventoryAnalytics,
  getBookAnalytics
} = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth/authenticate');
const { authorize } = require('../middleware/auth/authorize');

const router = express.Router();

router.use(authenticate);
router.use(authorize('admin', 'staff'));

router.get('/sales', getSalesAnalytics);
router.get('/users', getUserAnalytics);
router.get('/inventory', getInventoryAnalytics);
router.get('/books', getBookAnalytics);

module.exports = router;