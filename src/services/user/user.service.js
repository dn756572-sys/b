const User = require('../../models/User');
const Order = require('../../models/Order');
const logger = require('../../utils/logger/app-logger');

class UserService {
  async getUserProfile(userId) {
    const user = await User.findById(userId)
      .select('-password')
      .populate('department', 'name code');

    if (!user) {
      throw new Error('User not found');
    }

    return user;
  }

  async updateUserProfile(userId, updateData) {
    const allowedUpdates = [
      'firstName', 'lastName', 'phone', 'avatar', 
      'department', 'program', 'semester'
    ];
    
    const updates = {};
    allowedUpdates.forEach(field => {
      if (updateData[field] !== undefined) {
        updates[field] = updateData[field];
      }
    });

    const user = await User.findByIdAndUpdate(
      userId,
      updates,
      {
        new: true,
        runValidators: true
      }
    ).select('-password');

    if (!user) {
      throw new Error('User not found');
    }

    return user;
  }

  async getUserStats(userId) {
    const [orderStats, recentOrders] = await Promise.all([
      Order.getOrderStats(userId),
      Order.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('items.book', 'title coverImage')
    ]);

    return {
      orderStats,
      recentOrders
    };
  }

  async searchUsers(searchCriteria, page = 1, limit = 10) {
    const { query, role, department, isActive } = searchCriteria;
    const skip = (page - 1) * limit;

    const filter = {};

    if (query) {
      filter.$or = [
        { universityId: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
        { firstName: { $regex: query, $options: 'i' } },
        { lastName: { $regex: query, $options: 'i' } }
      ];
    }

    if (role) filter.role = role;
    if (department) filter.department = department;
    if (isActive !== undefined) filter.isActive = isActive;

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter)
    ]);

    return {
      users,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total
      }
    };
  }

  async deactivateUser(userId, adminId, reason = '') {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    user.isActive = false;
    user.deactivatedAt = new Date();
    user.deactivatedBy = adminId;
    user.deactivationReason = reason;

    await user.save();

    logger.info(`User ${user.universityId} deactivated by admin ${adminId}`);

    return user;
  }

  async activateUser(userId, adminId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    user.isActive = true;
    user.deactivatedAt = undefined;
    user.deactivatedBy = undefined;
    user.deactivationReason = undefined;

    await user.save();

    logger.info(`User ${user.universityId} activated by admin ${adminId}`);

    return user;
  }

  async getUserActivity(userId, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const activity = await Order.aggregate([
      {
        $match: {
          user: mongoose.Types.ObjectId(userId),
          createdAt: { $gte: startDate }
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
          orders: { $sum: 1 },
          revenue: { $sum: '$totalAmount.grandTotal' }
        }
      },
      {
        $project: {
          _id: 0,
          date: '$_id',
          orders: 1,
          revenue: { $round: ['$revenue', 2] }
        }
      },
      { $sort: { date: 1 } }
    ]);

    return activity;
  }
}

module.exports = new UserService();