const express = require('express');
const {
  createPaymentIntent,
  confirmPayment,
  processUniversityBilling,
  processRefund,
  getPaymentMethods,
  handleWebhook
} = require('../controllers/payment.controller');
const { authenticate } = require('../middleware/auth/authenticate');
const { authorize } = require('../middleware/auth/authorize');

const router = express.Router();

// Webhook needs to be before authentication middleware
router.post('/webhook', handleWebhook);

// Authenticated routes
router.use(authenticate);

router.get('/methods', getPaymentMethods);
router.post('/create-intent', createPaymentIntent);
router.post('/confirm', confirmPayment);
router.post('/university-billing', processUniversityBilling);

// Admin only routes
router.post('/refund', authorize('admin'), processRefund);

module.exports = router;