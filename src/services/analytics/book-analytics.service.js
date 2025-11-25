const Book = require('../../models/Book');
const Order = require('../../models/Order');
const Review = require('../../models/Review');
const logger = require('../../utils/logger/app-logger');

class BookAnalyticsService {
  async getBookPerformance(bookId, startDate, endDate) {
    const [salesData, reviewStats, inventoryData] = await Promise.all([
      this.getSalesData(bookId, startDate, endDate),
      Review.getBookRatingStats(bookId),
      this.getInventoryData(bookId)
    ]);

    const performance = {
      sales: salesData,
      reviews: reviewStats,
      inventory: inventoryData,
      metrics: this.calculatePerformanceMetrics(salesData, reviewStats, inventoryData)
    };

    return performance;
  }

  async getSalesData(bookId, startDate, endDate) {
    const salesData = await Order.aggregate([
      {
        $match: {
          'items.book': bookId,
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          },
          status: { $ne: 'cancelled' }
        }
      },
      { $unwind: '$items' },
      {
        $match: {
          'items.book': bookId
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt'
            }
          },
          quantitySold: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          orderCount: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          date: '$_id',
          quantitySold: 1,
          revenue: { $round: ['$revenue', 2] },
          orderCount: 1,
          averageOrderValue: { $round: [{ $divide: ['$revenue', '$orderCount'] }, 2] }
        }
      },
      { $sort: { date: 1 } }
    ]);

    return salesData;
  }

  async getInventoryData(bookId) {
    const book = await Book.findById(bookId)
      .select('inventory metadata')
      .populate('categories', 'name');

    if (!book) {
      throw new Error('Book not found');
    }

    const turnoverRate = await this.calculateTurnoverRate(bookId);
    const stockoutHistory = await this.getStockoutHistory(bookId);

    return {
      currentStock: book.inventory.quantity,
      lowStockThreshold: book.inventory.lowStockThreshold,
      reorderQuantity: book.inventory.reorderQuantity,
      totalSales: book.metadata.totalSales || 0,
      turnoverRate,
      stockoutHistory,
      stockHealth: this.calculateStockHealth(book.inventory.quantity, book.inventory.lowStockThreshold)
    };
  }

  async calculateTurnoverRate(bookId) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const salesData = await Order.aggregate([
      {
        $match: {
          'items.book': bookId,
          createdAt: { $gte: thirtyDaysAgo },
          status: { $ne: 'cancelled' }
        }
      },
      { $unwind: '$items' },
      {
        $match: {
          'items.book': bookId
        }
      },
      {
        $group: {
          _id: null,
          totalSold: { $sum: '$items.quantity' }
        }
      }
    ]);

    const book = await Book.findById(bookId).select('inventory.quantity');
    const averageInventory = book.inventory.quantity;
    const totalSold = salesData[0]?.totalSold || 0;

    return averageInventory > 0 ? (totalSold / averageInventory) : 0;
  }

  async getStockoutHistory(bookId) {
    const stockouts = await Order.aggregate([
      {
        $match: {
          'items.book': bookId,
          status: { $ne: 'cancelled' }
        }
      },
      { $unwind: '$items' },
      {
        $match: {
          'items.book': bookId
        }
      },
      {
        $lookup: {
          from: 'books',
          localField: 'items.book',
          foreignField: '_id',
          as: 'bookInfo'
        }
      },
      { $unwind: '$bookInfo' },
      {
        $project: {
          date: '$createdAt',
          quantity: '$items.quantity',
          wasLowStock: {
            $lte: [
              '$bookInfo.inventory.quantity',
              '$bookInfo.inventory.lowStockThreshold'
            ]
          }
        }
      },
      {
        $match: {
          wasLowStock: true
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m',
              date: '$date'
            }
          },
          lowStockOccurrences: { $sum: 1 },
          affectedSales: { $sum: '$quantity' }
        }
      },
      {
        $project: {
          _id: 0,
          month: '$_id',
          lowStockOccurrences: 1,
          affectedSales: 1
        }
      },
      { $sort: { month: -1 } },
      { $limit: 6 }
    ]);

    return stockouts;
  }

  calculateStockHealth(currentStock, lowStockThreshold) {
    if (currentStock === 0) return 'out_of_stock';
    if (currentStock <= lowStockThreshold) return 'low_stock';
    if (currentStock <= lowStockThreshold * 2) return 'adequate';
    return 'healthy';
  }

  calculatePerformanceMetrics(salesData, reviewStats, inventoryData) {
    const totalRevenue = salesData.reduce((sum, day) => sum + day.revenue, 0);
    const totalSold = salesData.reduce((sum, day) => sum + day.quantitySold, 0);
    const averageDailySales = totalSold / Math.max(salesData.length, 1);

    const metrics = {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalUnitsSold: totalSold,
      averageDailySales: Math.round(averageDailySales * 100) / 100,
      customerRating: reviewStats.averageRating,
      reviewCount: reviewStats.totalReviews,
      inventoryHealth: inventoryData.stockHealth,
      turnoverRate: Math.round(inventoryData.turnoverRate * 100) / 100,
      salesVelocity: this.calculateSalesVelocity(salesData),
      revenuePerUnit: totalSold > 0 ? totalRevenue / totalSold : 0
    };

    return metrics;
  }

  calculateSalesVelocity(salesData) {
    if (salesData.length < 2) return 0;

    const firstDay = salesData[0];
    const lastDay = salesData[salesData.length - 1];
    const daysBetween = (new Date(lastDay.date) - new Date(firstDay.date)) / (1000 * 60 * 60 * 24);

    const totalSold = salesData.reduce((sum, day) => sum + day.quantitySold, 0);
    return Math.round((totalSold / Math.max(daysBetween, 1)) * 100) / 100;
  }

  async getTopPerformingBooks(startDate, endDate, limit = 10) {
    const topBooks = await Order.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          },
          status: { $ne: 'cancelled' }
        }
      },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.book',
          totalRevenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          totalUnits: { $sum: '$items.quantity' },
          orderCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'books',
          localField: '_id',
          foreignField: '_id',
          as: 'bookInfo'
        }
      },
      { $unwind: '$bookInfo' },
      {
        $lookup: {
          from: 'reviews',
          let: { bookId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$book', '$$bookId'] },
                isApproved: true
              }
            },
            {
              $group: {
                _id: '$book',
                averageRating: { $avg: '$rating' },
                reviewCount: { $sum: 1 }
              }
            }
          ],
          as: 'reviewData'
        }
      },
      {
        $project: {
          _id: 0,
          bookId: '$_id',
          title: '$bookInfo.title',
          isbn: '$bookInfo.isbn',
          coverImage: '$bookInfo.coverImage',
          currentPrice: {
            $ifNull: ['$bookInfo.price.discounted', '$bookInfo.price.original']
          },
          totalRevenue: { $round: ['$totalRevenue', 2] },
          totalUnits: 1,
          orderCount: 1,
          averageRating: { $arrayElemAt: ['$reviewData.averageRating', 0] },
          reviewCount: { $arrayElemAt: ['$reviewData.reviewCount', 0] },
          revenuePerOrder: { $round: [{ $divide: ['$totalRevenue', '$orderCount'] }, 2] },
          conversionRate: {
            $round: [
              {
                $multiply: [
                  { $divide: ['$orderCount', '$bookInfo.metadata.totalViews'] },
                  100
                ]
              },
              2
            ]
          }
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: limit }
    ]);

    return topBooks;
  }

  async getBookTrends(timeframe = '30d') {
    let days;
    switch (timeframe) {
      case '7d':
        days = 7;
        break;
      case '30d':
        days = 30;
        break;
      case '90d':
        days = 90;
        break;
      default:
        days = 30;
    }

    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const trends = await Order.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          status: { $ne: 'cancelled' }
        }
      },
      { $unwind: '$items' },
      {
        $group: {
          _id: {
            book: '$items.book',
            week: {
              $week: '$createdAt'
            }
          },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          quantity: { $sum: '$items.quantity' }
        }
      },
      {
        $lookup: {
          from: 'books',
          localField: '_id.book',
          foreignField: '_id',
          as: 'bookInfo'
        }
      },
      { $unwind: '$bookInfo' },
      {
        $group: {
          _id: '$_id.book',
          title: { $first: '$bookInfo.title' },
          weeklyTrend: {
            $push: {
              week: '$_id.week',
              revenue: { $round: ['$revenue', 2] },
              quantity: '$quantity'
            }
          },
          totalRevenue: { $sum: '$revenue' },
          growthRate: {
            $avg: {
              $cond: [
                { $gt: ['$revenue', 0] },
                { $divide: ['$revenue', '$bookInfo.price.original'] },
                0
              ]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          bookId: '$_id',
          title: 1,
          weeklyTrend: 1,
          totalRevenue: { $round: ['$totalRevenue', 2] },
          growthRate: { $round: ['$growthRate', 4] },
          trendDirection: {
            $cond: [
              { $gt: ['$growthRate', 1.1] },
              'up',
              { $cond: [{ $lt: ['$growthRate', 0.9] }, 'down', 'stable'] }
            ]
          }
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: 20 }
    ]);

    return trends;
  }
}

module.exports = new BookAnalyticsService();