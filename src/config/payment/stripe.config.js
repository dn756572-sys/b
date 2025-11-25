const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const logger = require('../../utils/logger/app-logger');

const stripeConfig = {
  // Stripe configuration options
  apiVersion: '2023-10-16',
  maxNetworkRetries: 2,
  timeout: 30000,
  appInfo: {
    name: 'University Bookstore',
    version: '1.0.0',
    url: 'https://bookstore.university.edu'
  }
};

// Configure Stripe with additional options
stripe.setAppInfo(stripeConfig.appInfo);

// Stripe webhook event handlers
const webhookHandlers = {
  'payment_intent.succeeded': async (paymentIntent) => {
    logger.info(`Payment succeeded: ${paymentIntent.id}`);
    // Handle successful payment
  },
  'payment_intent.payment_failed': async (paymentIntent) => {
    logger.warn(`Payment failed: ${paymentIntent.id}`);
    // Handle failed payment
  },
  'charge.refunded': async (charge) => {
    logger.info(`Charge refunded: ${charge.id}`);
    // Handle refund
  },
  'customer.subscription.updated': async (subscription) => {
    logger.info(`Subscription updated: ${subscription.id}`);
    // Handle subscription update
  }
};

// Verify Stripe webhook signature
const verifyWebhookSignature = (payload, signature) => {
  try {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error('Webhook signature verification failed:', err.message);
    throw new Error(`Webhook Error: ${err.message}`);
  }
};

// Process Stripe webhook event
const processWebhookEvent = async (event) => {
  const handler = webhookHandlers[event.type];
  if (handler) {
    await handler(event.data.object);
  } else {
    logger.info(`Unhandled event type: ${event.type}`);
  }
};

module.exports = {
  stripe,
  stripeConfig,
  verifyWebhookSignature,
  processWebhookEvent
};