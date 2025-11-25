const nodemailer = require('nodemailer');
const logger = require('../../utils/logger/app-logger');

// Create transporter
const createTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: process.env.SMTP_PORT === '465',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    // Additional options for better reliability
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    rateDelta: 1000,
    rateLimit: 5
  });
};

// Email templates configuration
const emailTemplates = {
  welcome: {
    subject: 'Welcome to University Bookstore',
    template: 'welcome.html'
  },
  orderConfirmation: {
    subject: 'Order Confirmation - {{orderNumber}}',
    template: 'order-confirmation.html'
  },
  orderShipped: {
    subject: 'Your Order Has Shipped - {{orderNumber}}',
    template: 'order-shipped.html'
  },
  passwordReset: {
    subject: 'Password Reset Request',
    template: 'password-reset.html'
  },
  lowStockAlert: {
    subject: 'Low Stock Alert - {{productName}}',
    template: 'low-stock-alert.html'
  }
};

// Email sender configuration
const emailConfig = {
  from: {
    name: 'University Bookstore',
    address: process.env.SMTP_USER
  },
  replyTo: 'support@bookstore.university.edu',
  // Rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // max 100 emails per windowMs
  },
  // Retry configuration
  retry: {
    attempts: 3,
    delay: 1000
  }
};

// Verify transporter configuration
const verifyTransporter = async (transporter) => {
  try {
    await transporter.verify();
    logger.info('SMTP transporter configuration is correct');
    return true;
  } catch (error) {
    logger.error('SMTP transporter configuration error:', error);
    return false;
  }
};

// Template rendering function (simplified)
const renderTemplate = (templateName, data) => {
  // In a real application, you would use a template engine like Handlebars
  let template = '';
  
  switch (templateName) {
    case 'welcome.html':
      template = `
        <h2>Welcome to University Bookstore!</h2>
        <p>Dear {{firstName}},</p>
        <p>Your account has been successfully created.</p>
        <p>University ID: {{universityId}}</p>
        <p>Role: {{role}}</p>
      `;
      break;
    case 'order-confirmation.html':
      template = `
        <h2>Order Confirmation</h2>
        <p>Dear {{firstName}},</p>
        <p>Thank you for your order #{{orderNumber}}.</p>
        <p>Total: ${{totalAmount}}</p>
      `;
      break;
    default:
      template = '<p>{{message}}</p>';
  }

  // Simple template variable replacement
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => data[key] || match);
};

module.exports = {
  createTransporter,
  emailTemplates,
  emailConfig,
  verifyTransporter,
  renderTemplate
};