const rateLimit = require('express-rate-limit');
const { redisUtils } = require('../../config/database/redis.config');

// Redis store for rate limiting
const redisStore = {
  incr: async (key) => {
    return await redisUtils.incr(key);
  },
  
  decrement: async (key) => {
    // Redis doesn't have a direct decrement for this use case
    // We'll implement a custom solution if needed
  },
  
  resetKey: async (key) => {
    await redisUtils.del(key);
  }
};

// General rate limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: {
    status: 'error',
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  // store: redisStore // Uncomment to use Redis store
});

// Strict rate limiter for authentication endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 login attempts per windowMs
  message: {
    status: 'error',
    message: 'Too many authentication attempts from this IP, please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true // Don't count successful requests
});

// API key rate limiter
const apiKeyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // Limit each API key to 1000 requests per hour
  keyGenerator: (req) => {
    return req.headers['x-api-key'] || req.ip;
  },
  message: {
    status: 'error',
    message: 'API rate limit exceeded for this key.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Upload rate limiter
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // Limit each IP to 10 uploads per hour
  message: {
    status: 'error',
    message: 'Too many file uploads from this IP, please try again after an hour.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Payment endpoint rate limiter
const paymentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // Limit each IP to 20 payment attempts per hour
  message: {
    status: 'error',
    message: 'Too many payment attempts from this IP, please try again after an hour.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Dynamic rate limiter based on user role
const dynamicLimiter = (req, res) => {
  const user = req.user;
  
  if (user?.role === 'admin') {
    return rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 1000, // Higher limit for admins
      message: {
        status: 'error',
        message: 'Rate limit exceeded for admin account.'
      }
    })(req, res);
  }
  
  if (user?.role === 'faculty') {
    return rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 500, // Medium limit for faculty
      message: {
        status: 'error',
        message: 'Rate limit exceeded for faculty account.'
      }
    })(req, res);
  }
  
  // Default limit for students and anonymous users
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
      status: 'error',
      message: 'Rate limit exceeded.'
    }
  })(req, res);
};

// Rate limit by user ID for specific endpoints
const userBasedLimiter = (maxRequests = 100) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    keyGenerator: (req) => {
      return req.user?.id || req.ip;
    },
    message: {
      status: 'error',
      message: `Too many requests from this user, please try again later.`
    },
    standardHeaders: true,
    legacyHeaders: false
  });
};

module.exports = {
  generalLimiter,
  authLimiter,
  apiKeyLimiter,
  uploadLimiter,
  paymentLimiter,
  dynamicLimiter,
  userBasedLimiter
};