const asyncHandler = require('../middleware/error/async-handler');
const paymentService = require('../services/payment/payment.service');
const orderService = require('../services/order/order.service');
const responseHelper = require('../utils/helpers/response-helper');
const logger = require('../utils/logger/app-logger');

// @desc    Create payment intent
// @route   POST /api/payments/create-intent
// @access  Private
exports.createPaymentIntent = asyncHandler(async (req, res, next) => {
  const { orderId, paymentMethod } = req.body;

  const result = await paymentService.createPaymentIntent(orderId, paymentMethod);

  res.status(200).json({
    status: 'success',
    data: result
  });
});

// @desc    Confirm payment
// @route   POST /api/payments/confirm
// @access  Private
exports.confirmPayment = asyncHandler(async (req, res, next) => {
  const { paymentIntentId } = req.body;

  const result = await paymentService.handlePaymentConfirmation(paymentIntentId);

  if (result.success) {
    res.status(200).json({
      status: 'success',
      message: 'Payment confirmed successfully',
      data: {
        order: result.order,
        payment: result.paymentIntent
      }
    });
  } else {
    res.status(400).json({
      status: 'error',
      message: `Payment failed: ${result.status}`,
      data: {
        status: result.status,
        order: result.order
      }
    });
  }
});

// @desc    Process university billing
// @route   POST /api/payments/university-billing
// @access  Private
exports.processUniversityBilling = asyncHandler(async (req, res, next) => {
  const { orderId, financialAidInfo } = req.body;

  const result = await paymentService.processUniversityBilling(orderId, financialAidInfo);

  res.status(200).json({
    status: 'success',
    message: 'University billing processed successfully',
    data: result
  });
});

// @desc    Process refund
// @route   POST /api/payments/refund
// @access  Private/Admin
exports.processRefund = asyncHandler(async (req, res, next) => {
  const { orderId, refundAmount, reason } = req.body;

  const result = await paymentService.refundPayment(orderId, refundAmount, reason);

  res.status(200).json({
    status: 'success',
    message: 'Refund processed successfully',
    data: result
  });
});

// @desc    Get available payment methods
// @route   GET /api/payments/methods
// @access  Private
exports.getPaymentMethods = asyncHandler(async (req, res, next) => {
  const methods = await paymentService.getPaymentMethods(req.user.id);

  res.status(200).json({
    status: 'success',
    data: {
      paymentMethods: methods
    }
  });
});

// @desc    Handle Stripe webhook
// @route   POST /api/payments/webhook
// @access  Public (Stripe calls this)
exports.handleWebhook = asyncHandler(async (req, res, next) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object;
      await paymentService.handlePaymentConfirmation(paymentIntent.id);
      break;
    case 'payment_intent.payment_failed':
      const failedPayment = event.data.object;
      logger.warn(`Payment failed: ${failedPayment.id}`);
      break;
    default:
      logger.info(`Unhandled event type: ${event.type}`);
  }

  res.status(200).json({ received: true });
});