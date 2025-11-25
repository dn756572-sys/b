const Book = require('../../models/Book');
const InventoryAlert = require('../../models/InventoryAlert');
const logger = require('../../utils/logger/app-logger');
const notificationService = require('../notification/email.service');

class InventoryService {
  async updateStock(bookId, quantity, type, reason = '') {
    const session = await Book.startSession();
    session.startTransaction();

    try {
      const book = await Book.findById(bookId).session(session);
      if (!book) {
        throw new Error('Book not found');
      }

      const oldQuantity = book.inventory.quantity;
      
      if (type === 'sale') {
        book.inventory.quantity -= quantity;
      } else if (type === 'restock') {
        book.inventory.quantity += quantity;
        book.metadata.lastRestocked = new Date();
      } else if (type === 'adjustment') {
        book.inventory.quantity = quantity;
      }

      // Update status based on inventory
      if (book.inventory.quantity === 0) {
        book.status = 'out_of_stock';
      } else if (book.status === 'out_of_stock') {
        book.status = 'active';
      }

      await book.save({ session });

      // Check for low stock alert
      if (this.shouldTriggerLowStockAlert(oldQuantity, book.inventory.quantity, book.inventory.lowStockThreshold)) {
        await this.createLowStockAlert(book, oldQuantity, book.inventory.quantity);
      }

      // Log stock movement
      await this.logStockMovement(book, quantity, type, reason, oldQuantity, book.inventory.quantity);

      await session.commitTransaction();
      session.endSession();

      logger.info(`Inventory updated for book ${book.title}: ${type} ${quantity} units`);

      return book;

    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      logger.error('Error updating inventory:', error);
      throw error;
    }
  }

  async getLowStockItems(threshold = null) {
    const filter = {
      status: 'active',
      $expr: {
        $lte: [
          '$inventory.quantity',
          threshold || '$inventory.lowStockThreshold'
        ]
      }
    };

    return await Book.find(filter)
      .populate('categories', 'name')
      .populate('publisher', 'name')
      .sort({ 'inventory.quantity': 1 });
  }

  async getInventorySummary() {
    const summary = await Book.aggregate([
      {
        $group: {
          _id: null,
          totalBooks: { $sum: 1 },
          totalQuantity: { $sum: '$inventory.quantity' },
          totalValue: {
            $sum: {
              $multiply: [
                '$inventory.quantity',
                { $ifNull: ['$price.discounted', '$price.original'] }
              ]
            }
          },
          lowStockItems: {
            $sum: {
              $cond: [
                {
                  $lte: [
                    '$inventory.quantity',
                    '$inventory.lowStockThreshold'
                  ]
                },
                1,
                0
              ]
            }
          },
          outOfStockItems: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'out_of_stock'] },
                1,
                0
              ]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          totalBooks: 1,
          totalQuantity: 1,
          totalValue: { $round: ['$totalValue', 2] },
          lowStockItems: 1,
          outOfStockItems: 1
        }
      }
    ]);

    return summary[0] || {
      totalBooks: 0,
      totalQuantity: 0,
      totalValue: 0,
      lowStockItems: 0,
      outOfStockItems: 0
    };
  }

  async getInventoryByCategory() {
    return await Book.aggregate([
      {
        $lookup: {
          from: 'categories',
          localField: 'categories',
          foreignField: '_id',
          as: 'categoryDetails'
        }
      },
      {
        $unwind: '$categoryDetails'
      },
      {
        $group: {
          _id: '$categoryDetails._id',
          categoryName: { $first: '$categoryDetails.name' },
          totalBooks: { $sum: 1 },
          totalQuantity: { $sum: '$inventory.quantity' },
          totalValue: {
            $sum: {
              $multiply: [
                '$inventory.quantity',
                { $ifNull: ['$price.discounted', '$price.original'] }
              ]
            }
          },
          averagePrice: {
            $avg: { $ifNull: ['$price.discounted', '$price.original'] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          categoryId: '$_id',
          categoryName: 1,
          totalBooks: 1,
          totalQuantity: 1,
          totalValue: { $round: ['$totalValue', 2] },
          averagePrice: { $round: ['$averagePrice', 2] }
        }
      },
      { $sort: { totalValue: -1 } }
    ]);
  }

  async createRestockOrder(bookId, quantity, reason = 'low_stock') {
    const book = await Book.findById(bookId);
    if (!book) {
      throw new Error('Book not found');
    }

    const restockQuantity = quantity || book.inventory.reorderQuantity;

    // In a real application, this would create a purchase order
    // For now, we'll just update the inventory
    await this.updateStock(bookId, restockQuantity, 'restock', reason);

    logger.info(`Restock order created for ${book.title}: ${restockQuantity} units`);

    return {
      book: book.title,
      quantity: restockQuantity,
      estimatedCost: restockQuantity * book.price.original,
      reason
    };
  }

  shouldTriggerLowStockAlert(oldQuantity, newQuantity, threshold) {
    return oldQuantity > threshold && newQuantity <= threshold;
  }

  async createLowStockAlert(book, oldQuantity, newQuantity) {
    const alert = await InventoryAlert.create({
      book: book._id,
      type: 'low_stock',
      severity: newQuantity === 0 ? 'high' : 'medium',
      message: `Low stock alert: ${book.title} has ${newQuantity} units remaining (threshold: ${book.inventory.lowStockThreshold})`,
      details: {
        oldQuantity,
        newQuantity,
        threshold: book.inventory.lowStockThreshold
      },
      isResolved: false
    });

    // Send notification to admins
    await this.sendLowStockNotification(book, newQuantity);

    logger.warn(`Low stock alert created for ${book.title}`);

    return alert;
  }

  async logStockMovement(book, quantity, type, reason, oldQuantity, newQuantity) {
    // In a real application, this would log to a separate StockMovement collection
    logger.info('Stock movement logged:', {
      book: book.title,
      isbn: book.isbn,
      quantity,
      type,
      reason,
      oldQuantity,
      newQuantity,
      timestamp: new Date()
    });
  }

  async sendLowStockNotification(book, currentQuantity) {
    try {
      const subject = `Low Stock Alert - ${book.title}`;
      const html = `
        <h2>Low Stock Alert</h2>
        <p>The following book is running low on inventory:</p>
        
        <h3>Book Details</h3>
        <ul>
          <li><strong>Title:</strong> ${book.title}</li>
          <li><strong>ISBN:</strong> ${book.isbn}</li>
          <li><strong>Current Stock:</strong> ${currentQuantity}</li>
          <li><strong>Low Stock Threshold:</strong> ${book.inventory.lowStockThreshold}</li>
          <li><strong>Reorder Quantity:</strong> ${book.inventory.reorderQuantity}</li>
        </ul>
        
        <p>Please consider restocking this item.</p>
      `;

      // In a real application, this would send to admin users
      const adminEmail = process.env.ADMIN_EMAIL;
      if (adminEmail) {
        await notificationService.sendEmail(adminEmail, subject, html);
      }
    } catch (error) {
      logger.error('Error sending low stock notification:', error);
    }
  }

  async getInventoryAlerts(resolved = false) {
    return await InventoryAlert.find({ isResolved: resolved })
      .populate('book', 'title isbn inventory coverImage')
      .sort({ createdAt: -1 });
  }

  async resolveAlert(alertId, resolutionNotes = '') {
    return await InventoryAlert.findByIdAndUpdate(
      alertId,
      {
        isResolved: true,
        resolvedAt: new Date(),
        resolutionNotes
      },
      { new: true }
    );
  }
}

module.exports = new InventoryService();