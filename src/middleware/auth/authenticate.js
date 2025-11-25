const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const { responseHelper } = require('../../utils/helpers/response-helper');
const logger = require('../../utils/logger/app-logger');

const authenticate = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return responseHelper.unauthorized(res, 'Access token required');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    
    if (!user) {
      return responseHelper.unauthorized(res, 'Invalid token');
    }

    if (!user.IsActive) {
      return responseHelper.unauthorized(res, 'Account is deactivated');
    }

    req.user = {
      id: user.UserID,
      email: user.Email,
      role: user.Role || user.UserType,
      universityId: user.UniversityID
    };

    next();
  } catch (error) {
    logger.error('Authentication error:', error);
    
    if (error.name === 'JsonWebTokenError') {
      return responseHelper.unauthorized(res, 'Invalid token');
    }
    
    if (error.name === 'TokenExpiredError') {
      return responseHelper.unauthorized(res, 'Token expired');
    }
    
    responseHelper.error(res, 'Authentication failed', 500);
  }
};

module.exports = authenticate;