const cron = require('node-cron');
const Book = require('../../models/Book');
const InventoryAlert = require('../../models/InventoryAlert');
const emailService = require('../../services/notification/email.service');
const logger = require('../../utils/logger/app-logger');

class LowStockAlertJob {
  constructor() {
    this.job = null;
  }

  start() {
    // Run every day at 8:00 AM
    this.job = cron.schedule('0 8 * * *', async () => {
      try {
        await this.checkLowStock();
      } catch (error) {
        logger.error('Low stock alert job failed:', error);
      }
    });

    logger.info('Low stock alert job started');
  }

  stop() {
    if (this.job) {
      this.job.stop();
      logger.info('Low stock alert job stopped');
    }
  }

  async checkLowStock() {
    logger.info('Checking for low stock items...');

    const lowStockBooks = await Book.find({
      status: 'active',
      $expr: {
        $lte: [
          '$inventory.quantity',
          '$inventory.lowStockThreshold'
        ]
      }
    }).populate('categories', 'name');

    if (lowStockBooks.length === 0) {
      logger.info('No low stock items found');
      return;
    }

    logger.info(`Found ${lowStockBooks.length} low stock items`);

    // Create alerts and send notifications
    for (const book of lowStockBooks) {
      await this.createAlertAndNotify(book);
    }

    // Send summary email to admin
    await this.sendSummaryEmail(lowStockBooks);
  }

  async createAlertAndNotify(book) {
    try {
      // Check if alert already exists
      const existingAlert = await InventoryAlert.findOne({
        book: book._id,
        type: 'low_stock',
        isResolved: false
      });

      if (!existingAlert) {
        // Create new alert
        await InventoryAlert.createLowStockAlert(book, book.inventory.quantity, book.inventory.quantity);
        
        // Send immediate notification for critical stock (0 or 1)
        if (book.inventory.quantity <= 1) {
          await emailService.sendLowStockAlertEmail(book, book.inventory.quantity);
        }
      }
    } catch (error) {
      logger.error(`Error creating alert for book ${book.title}:`, error);
    }
  }

  async sendSummaryEmail(lowStockBooks) {
    try {
      const criticalStock = lowStockBooks.filter(book => book.inventory.quantity === 0);
      const veryLowStock = lowStockBooks.filter(book => book.inventory.quantity <= 3);
      const lowStock = lowStockBooks.filter(book => book.inventory.quantity > 3);

      const subject = `Low Stock Alert Summary - ${new Date().toLocaleDateString()}`;
      const html = `
        <h2>Low Stock Alert Summary</h2>
        <p>Here is the summary of low stock items as of ${new Date().toLocaleString()}:</p>
        
        ${criticalStock.length > 0 ? `
          <h3 style="color: #dc3545;">🚨 Critical Stock (Out of Stock)</h3>
          <ul>
            ${criticalStock.map(book => `
              <li><strong>${book.title}</strong> - ISBN: ${book.isbn} - Stock: ${book.inventory.quantity}</li>
            `).join('')}
          </ul>
        ` : ''}
        
        ${veryLowStock.length > 0 ? `
          <h3 style="color: #fd7e14;">⚠️ Very Low Stock (≤ 3 units)</h3>
          <ul>
            ${veryLowStock.map(book => `
              <li><strong>${book.title}</strong> - ISBN: ${book.isbn} - Stock: ${book.inventory.quantity}</li>
            `).join('')}
          </ul>
        ` : ''}
        
        ${lowStock.length > 0 ? `
          <h3 style="color: #ffc107;">📉 Low Stock</h3>
          <ul>
            ${lowStock.map(book => `
              <li><strong>${book.title}</strong> - ISBN: ${book.isbn} - Stock: ${book.inventory.quantity} (Threshold: ${book.inventory.lowStockThreshold})</li>
            `).join('')}
          </ul>
        ` : ''}
        
        <p>Total low stock items: ${lowStockBooks.length}</p>
        <p>Please review and take appropriate action.</p>
      `;

      const adminEmail = process.env.ADMIN_EMAIL;
      if (adminEmail) {
        await emailService.sendEmail(adminEmail, subject, html);
        logger.info('Low stock summary email sent to admin');
      }
    } catch (error) {
      logger.error('Error sending low stock summary email:', error);
    }
  }

  async runManualCheck() {
    logger.info('Running manual low stock check...');
    await this.checkLowStock();
  }
}

module.exports = new LowStockAlertJob();