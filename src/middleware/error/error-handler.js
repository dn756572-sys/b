const logger = require('../../utils/logger/app-logger');
const { responseHelper } = require('../../utils/helpers/response-helper');

const errorHandler = (err, req, res, next) => {
  logger.error('Error occurred:', err);

  // Database errors
  if (err.name === 'ConnectionError') {
    return responseHelper.error(res, 'Database connection failed', 503);
  }

  if (err.name === 'RequestError') {
    return responseHelper.error(res, 'Database request failed', 500);
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    return responseHelper.validationError(res, err.errors);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return responseHelper.unauthorized(res, 'Invalid token');
  }

  if (err.name === 'TokenExpiredError') {
    return responseHelper.unauthorized(res, 'Token expired');
  }

  // Default error
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';

  responseHelper.error(res, message, statusCode);
};

module.exports = errorHandler;