const User = require('../../models/User');
const logger = require('../../utils/logger/app-logger');

class AuthService {
  static async registerUser(userData) {
    try {
      // Check if user already exists
      const existingUser = await User.findByEmail(userData.Email);
      if (existingUser) {
        throw new Error('User already exists with this email');
      }

      // Create user
      const user = await User.create(userData);
      
      // Generate token
      const token = User.generateAuthToken(user);
      
      // Update last login
      await User.updateLastLogin(user.UserID);

      return {
        user: {
          UserID: user.UserID,
          Email: user.Email,
          FirstName: user.FirstName,
          LastName: user.LastName,
          UserType: user.UserType,
          Role: user.Role
        },
        token
      };
    } catch (error) {
      logger.error('AuthService - Register error:', error);
      throw error;
    }
  }

  static async loginUser(email, password) {
    try {
      // Find user
      const user = await User.findByEmail(email);
      if (!user) {
        throw new Error('Invalid email or password');
      }

      // Verify password
      const isPasswordValid = await User.comparePassword(password, user.PasswordHash);
      if (!isPasswordValid) {
        throw new Error('Invalid email or password');
      }

      // Check account status
      if (!user.IsActive) {
        throw new Error('Account is deactivated');
      }

      // Generate token
      const token = User.generateAuthToken(user);
      
      // Update last login
      await User.updateLastLogin(user.UserID);

      return {
        user: {
          UserID: user.UserID,
          Email: user.Email,
          FirstName: user.FirstName,
          LastName: user.LastName,
          UserType: user.UserType,
          Role: user.Role,
          UniversityID: user.UniversityID,
          UniversityName: user.UniversityName
        },
        token
      };
    } catch (error) {
      logger.error('AuthService - Login error:', error);
      throw error;
    }
  }

  static async validateToken(token) {
    try {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      const user = await User.findById(decoded.id);
      if (!user || !user.IsActive) {
        throw new Error('Invalid token');
      }

      return {
        id: user.UserID,
        email: user.Email,
        role: user.Role || user.UserType,
        universityId: user.UniversityID
      };
    } catch (error) {
      logger.error('AuthService - Token validation error:', error);
      throw error;
    }
  }

  static async changePassword(userId, currentPassword, newPassword) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Verify current password
      const isCurrentPasswordValid = await User.comparePassword(currentPassword, user.PasswordHash);
      if (!isCurrentPasswordValid) {
        throw new Error('Current password is incorrect');
      }

      // Update password
      const hashedNewPassword = await bcrypt.hash(newPassword, 12);
      await User.updatePassword(userId, hashedNewPassword);

      return { success: true };
    } catch (error) {
      logger.error('AuthService - Change password error:', error);
      throw error;
    }
  }
}

module.exports = AuthService;