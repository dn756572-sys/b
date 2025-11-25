const { validationResult } = require('express-validator');
const logger = require('../../utils/logger/app-logger');

/**
 * Middleware to handle validation errors from express-validator
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(error => ({
      field: error.path,
      message: error.msg,
      value: error.value
    }));

    logger.warn('Validation errors:', {
      path: req.path,
      method: req.method,
      errors: errorMessages
    });

    return res.status(400).json({
      status: 'error',
      message: 'Validation failed',
      errors: errorMessages
    });
  }

  next();
};

/**
 * Custom error class for validation errors
 */
class ValidationError extends Error {
  constructor(message, fieldErrors = []) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Custom error class for business logic errors
 */
class BusinessError extends Error {
  constructor(message, code = 'BUSINESS_ERROR') {
    super(message);
    this.name = 'BusinessError';
    this.statusCode = 422;
    this.code = code;
  }
}

/**
 * Custom error class for authentication errors
 */
class AuthenticationError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'AuthenticationError';
    this.statusCode = 401;
  }
}

/**
 * Custom error class for authorization errors
 */
class AuthorizationError extends Error {
  constructor(message = 'Insufficient permissions') {
    super(message);
    this.name = 'AuthorizationError';
    this.statusCode = 403;
  }
}

/**
 * Custom error class for not found errors
 */
class NotFoundError extends Error {
  constructor(resource = 'Resource') {
    super(`${resource} not found`);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

/**
 * Custom error class for conflict errors (duplicate resources)
 */
class ConflictError extends Error {
  constructor(message = 'Resource already exists') {
    super(message);
    this.name = 'ConflictError';
    this.statusCode = 409;
  }
}

/**
 * Error handler for custom errors
 */
const handleCustomErrors = (err, req, res, next) => {
  if (err instanceof ValidationError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      errors: err.fieldErrors
    });
  }

  if (err instanceof BusinessError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      code: err.code
    });
  }

  if (err instanceof AuthenticationError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message
    });
  }

  if (err instanceof AuthorizationError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message
    });
  }

  if (err instanceof NotFoundError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message
    });
  }

  if (err instanceof ConflictError) {
    return res.status(err.statusCode).json({
      status: 'error',
      message: err.message
    });
  }

  // Pass to default error handler if not a custom error
  next(err);
};

/**
 * Error mapper for consistent error responses
 */
const errorMapper = {
  // MongoDB duplicate key error
  duplicateKey: (error) => {
    if (error.code === 11000) {
      const field = Object.keys(error.keyValue)[0];
      const value = error.keyValue[field];
      return new ConflictError(`${field} '${value}' already exists`);
    }
    return error;
  },

  // MongoDB cast error (invalid ID)
  castError: (error) => {
    if (error.name === 'CastError') {
      return new NotFoundError(`${error.path} not found`);
    }
    return error;
  },

  // MongoDB validation error
  validationError: (error) => {
    if (error.name === 'ValidationError') {
      const fieldErrors = Object.values(error.errors).map(err => ({
        field: err.path,
        message: err.message,
        value: err.value
      }));
      return new ValidationError('Database validation failed', fieldErrors);
    }
    return error;
  },

  // JWT errors
  jwtError: (error) => {
    if (error.name === 'JsonWebTokenError') {
      return new AuthenticationError('Invalid token');
    }
    if (error.name === 'TokenExpiredError') {
      return new AuthenticationError('Token expired');
    }
    return error;
  }
};

/**
 * Map common errors to custom errors
 */
const mapCommonErrors = (err, req, res, next) => {
  let mappedError = err;

  // Apply all mappers
  Object.values(errorMapper).forEach(mapper => {
    mappedError = mapper(mappedError);
  });

  next(mappedError);
};

module.exports = {
  handleValidationErrors,
  ValidationError,
  BusinessError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  handleCustomErrors,
  mapCommonErrors
};