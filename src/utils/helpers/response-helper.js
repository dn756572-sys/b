const responseHelper = {
  success: (res, data, statusCode = 200) => {
    return res.status(statusCode).json({
      success: true,
      ...data
    });
  },

  error: (res, message, statusCode = 500, errors = null) => {
    const response = {
      success: false,
      message: message
    };

    if (errors) {
      response.errors = errors;
    }

    return res.status(statusCode).json(response);
  },

  validationError: (res, errors) => {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors
    });
  },

  notFound: (res, resource = 'Resource') => {
    return res.status(404).json({
      success: false,
      message: `${resource} not found`
    });
  },

  unauthorized: (res, message = 'Unauthorized access') => {
    return res.status(401).json({
      success: false,
      message: message
    });
  },

  forbidden: (res, message = 'Access forbidden') => {
    return res.status(403).json({
      success: false,
      message: message
    });
  }
};

module.exports = { responseHelper };