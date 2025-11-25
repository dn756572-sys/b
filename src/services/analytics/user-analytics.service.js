const User = require('../../models/User');
const Order = require('../../models/Order');
const logger = require('../../utils/logger/app-logger');

class UserAnalyticsService {
  async getUserGrowth(startDate, endDate) {
    const userGrowth = await User.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          }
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
          newUsers: { $sum: 1 },
          newStudents: {
            $sum: { $cond: [{ $eq: ['$role', 'student'] }, 1, 0] }
          },
          newFaculty: {
            $sum: { $cond: [{ $eq: ['$role', 'faculty'] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          date: '$_id',
          newUsers: 1,
          newStudents: 1,
          newFaculty: 1
        }
      },
      { $sort: { date: 1 } }
    ]);

    return userGrowth;
  }

  async getUserDemographics() {
    const demographics = await User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          activeUsers: {
            $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
          },
          verifiedUsers: {
            $sum: { $cond: [{ $eq: ['$isVerified', true] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          role: '$_id',
          count: 1,
          activeUsers: 1,
          verifiedUsers: 1,
          activePercentage: {
            $multiply: [
              { $divide: ['$activeUsers', '$count'] },
              100
            ]
          }
        }
      }
    ]);

    return demographics;
  }

  async getUserEngagement(startDate, endDate) {
    const engagement = await Order.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          }
        }
      },
      {
        $group: {
          _id: '$user',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$totalAmount.grandTotal' },
          lastOrderDate: { $max: '$createdAt' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userInfo'
        }
      },
      { $unwind: '$userInfo' },
      {
        $group: {
          _id: null,
          totalUsersWithOrders: { $sum: 1 },
          averageOrdersPerUser: { $avg: '$orderCount' },
          averageSpendPerUser: { $avg: '$totalSpent' },
          repeatCustomers: {
            $sum: { $cond: [{ $gt: ['$orderCount', 1] }, 1, 0] }
          },
          highValueCustomers: {
            $sum: { $cond: [{ $gt: ['$totalSpent', 100] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          totalUsersWithOrders: 1,
          averageOrdersPerUser: { $round: ['$averageOrdersPerUser', 2] },
          averageSpendPerUser: { $round: ['$averageSpendPerUser', 2] },
          repeatCustomers: 1,
          highValueCustomers: 1,
          repeatRate: {
            $multiply: [
              { $divide: ['$repeatCustomers', '$totalUsersWithOrders'] },
              100
            ]
          }
        }
      }
    ]);

    return engagement[0] || {
      totalUsersWithOrders: 0,
      averageOrdersPerUser: 0,
      averageSpendPerUser: 0,
      repeatCustomers: 0,
      highValueCustomers: 0,
      repeatRate: 0
    };
  }

  async getDepartmentStatistics() {
    const departmentStats = await User.aggregate([
      {
        $match: {
          role: 'student',
          isActive: true
        }
      },
      {
        $group: {
          _id: '$department',
          studentCount: { $sum: 1 },
          averageOrders: { $avg: '$metadata.orderCount' },
          totalSpent: { $sum: '$metadata.totalSpent' }
        }
      },
      {
        $lookup: {
          from: 'departments',
          localField: '_id',
          foreignField: '_id',
          as: 'departmentInfo'
        }
      },
      { $unwind: '$departmentInfo' },
      {
        $project: {
          _id: 0,
          departmentId: '$_id',
          departmentName: '$departmentInfo.name',
          departmentCode: '$departmentInfo.code',
          studentCount: 1,
          averageOrders: { $round: ['$averageOrders', 2] },
          totalSpent: { $round: ['$totalSpent', 2] },
          averageSpendPerStudent: {
            $round: [
              { $divide: ['$totalSpent', '$studentCount'] },
              2
            ]
          }
        }
      },
      { $sort: { totalSpent: -1 } }
    ]);

    return departmentStats;
  }

  async getUserRetention(startDate, endDate) {
    const retention = await Order.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          }
        }
      },
      {
        $group: {
          _id: {
            user: '$user',
            month: {
              $dateToString: {
                format: '%Y-%m',
                date: '$createdAt'
              }
            }
          },
          orderCount: { $sum: 1 }
        }
      },
      {
        $group: {
          _id: '$_id.month',
          activeUsers: { $sum: 1 },
          returningUsers: {
            $sum: { $cond: [{ $gt: ['$orderCount', 1] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          _id: 0,
          month: '$_id',
          activeUsers: 1,
          returningUsers: 1,
          retentionRate: {
            $multiply: [
              { $divide: ['$returningUsers', '$activeUsers'] },
              100
            ]
          }
        }
      },
      { $sort: { month: 1 } }
    ]);

    return retention;
  }
}

module.exports = new UserAnalyticsService();