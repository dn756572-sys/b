const cron = require('node-cron');
const Order = require('../../models/Order');
const emailService = require('../../services/notification/email.service');
const logger = require('../../utils/logger/app-logger');

class OrderReminderJob {
  constructor() {
    this.job = null;
  }

  start() {
    // Run every day at 10:00 AM
    this.job = cron.schedule('0 10 * * *', async () => {
      try {
        await this.sendOrderReminders();
      } catch (error) {
        logger.error('Order reminder job failed:', error);
      }
    });

    logger.info('Order reminder job started');
  }

  stop() {
    if (this.job) {
      this.job.stop();
      logger.info('Order reminder job stopped');
    }
  }

  async sendOrderReminders() {
    logger.info('Sending order reminders...');

    // Find orders that are pending for more than 24 hours
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const pendingOrders = await Order.find({
      status: 'pending',
      createdAt: { $lte: twentyFourHoursAgo },
      'payment.status': 'pending'
    }).populate('user', 'firstName lastName email');

    if (pendingOrders.length === 0) {
      logger.info('No pending orders found for reminders');
      return;
    }

    logger.info(`Found ${pendingOrders.length} orders needing reminders`);

    let sentCount = 0;
    let failedCount = 0;

    for (const order of pendingOrders) {
      try {
        await this.sendReminderEmail(order);
        sentCount++;
        
        // Add a small delay to avoid overwhelming the email service
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        logger.error(`Failed to send reminder for order ${order.orderNumber}:`, error);
        failedCount++;
      }
    }

    logger.info(`Order reminders sent: ${sentCount} successful, ${failedCount} failed`);
  }

  async sendReminderEmail(order) {
    const subject = `Reminder: Complete Your Order - ${order.orderNumber}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2c5aa0;">Complete Your Order</h2>
        <p>Dear ${order.user.firstName},</p>
        
        <p>We noticed that you started an order but haven't completed it yet. Your order <strong>${order.orderNumber}</strong> is still pending.</p>
        
        <h3>Order Summary</h3>
        <ul>
          ${order.items.map(item => `
            <li>${item.book.title} - Qty: ${item.quantity} - $${item.price.toFixed(2)}</li>
          `).join('')}
        </ul>
        
        <p><strong>Total Amount: $${order.totalAmount.grandTotal.toFixed(2)}</strong></p>
        
        <p>To complete your order, please visit your cart and proceed with the payment.</p>
        
        <div style="text-align: center; margin: 20px 0;">
          <a href="${process.env.CLIENT_URL}/cart" 
             style="background: #2c5aa0; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px;">
            Complete Your Order
          </a>
        </div>
        
        <p>If you have any questions or need assistance, please contact our support team.</p>
        
        <p>Thank you for considering University Bookstore!</p>
      </div>
    `;

    await emailService.sendEmail(order.user.email, subject, html);
    logger.info(`Reminder sent for order ${order.orderNumber}`);
  }

  async runManualReminders() {
    logger.info('Running manual order reminders...');
    await this.sendOrderReminders();
  }
}

module.exports = new OrderReminderJob();