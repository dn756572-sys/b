const Book = require('../../models/Book');
const Order = require('../../models/Order');
const InventoryAlert = require('../../models/InventoryAlert');
const logger = require('../../utils/logger/app-logger');

class InventoryAnalyticsService {
  async getInventoryOverview() {
    const overview = await Book.aggregate([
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
          activeBooks: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
          },
          outOfStockBooks: {
            $sum: { $cond: [{ $eq: ['$status', 'out_of_stock'] }, 1, 0] }
          },
          lowStockBooks: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    { $lte: ['$inventory.quantity', '$inventory.lowStockThreshold'] }
                  ]
                },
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
          activeBooks: 1,
          outOfStockBooks: 1,
          lowStockBooks: 1,
          stockHealth: {
            $multiply: [
              { $divide: ['$activeBooks', '$totalBooks'] },
              100
            ]
          }
        }
      }
    ]);

    return overview[0] || {
      totalBooks: 0,
      totalQuantity: 0,
      totalValue: 0,
      activeBooks: 0,
      outOfStockBooks: 0,
      lowStockBooks: 0,
      stockHealth: 0
    };
  }

  async getInventoryTurnover(startDate, endDate) {
    const turnover = await Order.aggregate([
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
          totalSold: { $sum: '$items.quantity' },
          totalRevenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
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
        $project: {
          _id: 0,
          bookId: '$_id',
          title: '$bookInfo.title',
          isbn: '$bookInfo.isbn',
          currentStock: '$bookInfo.inventory.quantity',
          totalSold: 1,
          totalRevenue: { $round: ['$totalRevenue', 2] },
          turnoverRate: {
            $cond: [
              { $gt: ['$bookInfo.inventory.quantity', 0] },
              {
                $divide: [
                  '$totalSold',
                  '$bookInfo.inventory.quantity'
                ]
              },
              0
            ]
          },
          averagePrice: {
            $round: [
              { $divide: ['$totalRevenue', '$totalSold'] },
              2
            ]
          }
        }
      },
      { $sort: { totalSold: -1 } },
      { $limit: 20 }
    ]);

    return turnover;
  }

  async getStockMovement(startDate, endDate) {
    const movement = await Order.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          }
        }
      },
      { $unwind: '$items' },
      {
        $group: {
          _id: {
            book: '$items.book',
            month: {
              $dateToString: {
                format: '%Y-%m',
                date: '$createdAt'
              }
            }
          },
          soldQuantity: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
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
          _id: '$_id.month',
          totalSold: { $sum: '$soldQuantity' },
          totalRevenue: { $sum: '$revenue' },
          uniqueBooksSold: { $sum: 1 },
          averagePrice: { $avg: '$bookInfo.price.original' }
        }
      },
      {
        $project: {
          _id: 0,
          month: '$_id',
          totalSold: 1,
          totalRevenue: { $round: ['$totalRevenue', 2] },
          uniqueBooksSold: 1,
          averagePrice: { $round: ['$averagePrice', 2] },
          averageSoldPerBook: {
            $round: [
              { $divide: ['$totalSold', '$uniqueBooksSold'] },
              2
            ]
          }
        }
      },
      { $sort: { month: 1 } }
    ]);

    return movement;
  }

  async getCategoryInventory() {
    const categoryInventory = await Book.aggregate([
      {
        $match: {
          status: 'active'
        }
      },
      { $unwind: '$categories' },
      {
        $lookup: {
          from: 'categories',
          localField: 'categories',
          foreignField: '_id',
          as: 'categoryInfo'
        }
      },
      { $unwind: '$categoryInfo' },
      {
        $group: {
          _id: '$categoryInfo._id',
          categoryName: { $first: '$categoryInfo.name' },
          bookCount: { $sum: 1 },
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
          },
          lowStockCount: {
            $sum: {
              $cond: [
                { $lte: ['$inventory.quantity', '$inventory.lowStockThreshold'] },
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
          categoryId: '$_id',
          categoryName: 1,
          bookCount: 1,
          totalQuantity: 1,
          totalValue: { $round: ['$totalValue', 2] },
          averagePrice: { $round: ['$averagePrice', 2] },
          lowStockCount: 1,
          lowStockPercentage: {
            $multiply: [
              { $divide: ['$lowStockCount', '$bookCount'] },
              100
            ]
          }
        }
      },
      { $sort: { totalValue: -1 } }
    ]);

    return categoryInventory;
  }

  async getRestockRecommendations() {
    const recommendations = await Book.aggregate([
      {
        $match: {
          status: 'active',
          $expr: {
            $lte: [
              '$inventory.quantity',
              '$inventory.lowStockThreshold'
            ]
          }
        }
      },
      {
        $lookup: {
          from: 'orders',
          let: { bookId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $in: ['$$bookId', '$items.book'] },
                    { $gte: ['$createdAt', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)] }
                  ]
                }
              }
            },
            { $unwind: '$items' },
            {
              $match: {
                $expr: { $eq: ['$items.book', '$$bookId'] }
              }
            },
            {
              $group: {
                _id: null,
                totalSold: { $sum: '$items.quantity' },
                averageMonthlySold: { $avg: '$items.quantity' }
              }
            }
          ],
          as: 'salesData'
        }
      },
      {
        $project: {
          title: 1,
          isbn: 1,
          currentStock: '$inventory.quantity',
          lowStockThreshold: '$inventory.lowStockThreshold',
          reorderQuantity: '$inventory.reorderQuantity',
          monthlySales: { $arrayElemAt: ['$salesData.totalSold', 0] },
          averageMonthlySales: { $arrayElemAt: ['$salesData.averageMonthlySold', 0] },
          urgency: {
            $switch: {
              branches: [
                {
                  case: { $eq: ['$inventory.quantity', 0] },
                  then: 'critical'
                },
                {
                  case: { $lte: ['$inventory.quantity', 3] },
                  then: 'high'
                },
                {
                  case: { $lte: ['$inventory.quantity', '$inventory.lowStockThreshold'] },
                  then: 'medium'
                }
              ],
              default: 'low'
            }
          },
          recommendedOrder: {
            $max: [
              '$inventory.reorderQuantity',
              { $multiply: [{ $ifNull: ['$averageMonthlySales', 10] }, 2] }
            ]
          }
        }
      },
      { $sort: { urgency: -1, currentStock: 1 } }
    ]);

    return recommendations;
  }
}

module.exports = new InventoryAnalyticsService();