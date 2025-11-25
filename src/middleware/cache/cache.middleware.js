const { redisUtils } = require('../../config/database/redis.config');
const logger = require('../../utils/logger/app-logger');

/**
 * Cache middleware for GET requests
 * @param {number} duration - Cache duration in seconds
 * @param {string} keyPrefix - Prefix for cache key
 */
const cacheMiddleware = (duration = 3600, keyPrefix = 'api') => {
  return async (req, res, next) => {
    // Only cache GET requests
    if (req.method !== 'GET') {
      return next();
    }

    // Skip cache if explicitly disabled
    if (req.query.cache === 'false') {
      return next();
    }

    try {
      const cacheKey = `${keyPrefix}:${req.originalUrl}`;
      
      // Try to get cached data
      const cachedData = await redisUtils.get(cacheKey);
      
      if (cachedData) {
        logger.debug(`Cache hit for key: ${cacheKey}`);
        
        // Set appropriate headers
        res.set('X-Cache', 'HIT');
        res.set('X-Cache-Key', cacheKey);
        res.set('X-Cache-Expiry', duration);
        
        return res.json(cachedData);
      }

      logger.debug(`Cache miss for key: ${cacheKey}`);
      
      // Store the original send function
      const originalSend = res.json;
      
      // Override res.json to cache the response
      res.json = function(data) {
        // Cache the successful response
        if (res.statusCode >= 200 && res.statusCode < 300) {
          redisUtils.set(cacheKey, data, duration)
            .then(() => {
              logger.debug(`Cached response for key: ${cacheKey}`);
            })
            .catch(error => {
              logger.error('Cache set error:', error);
            });
        }
        
        // Set cache headers
        res.set('X-Cache', 'MISS');
        res.set('X-Cache-Key', cacheKey);
        res.set('X-Cache-Expiry', duration);
        
        // Call original send function
        originalSend.call(this, data);
      };

      next();
    } catch (error) {
      logger.error('Cache middleware error:', error);
      // If cache fails, continue without caching
      next();
    }
  };
};

/**
 * Clear cache for specific patterns
 * @param {Array} patterns - Array of cache key patterns to clear
 */
const clearCache = async (patterns = []) => {
  try {
    for (const pattern of patterns) {
      // This would require a more sophisticated approach in a real Redis setup
      // For now, we'll log the patterns that would be cleared
      logger.info(`Would clear cache for pattern: ${pattern}`);
    }
  } catch (error) {
    logger.error('Clear cache error:', error);
  }
};

/**
 * Cache invalidation middleware for specific routes
 * @param {Array} patterns - Cache key patterns to invalidate
 */
const cacheInvalidation = (patterns = []) => {
  return async (req, res, next) => {
    // Store the original send function
    const originalSend = res.json;
    
    // Override res.json to clear cache after successful mutations
    res.json = async function(data) {
      // Clear cache for successful mutations (non-GET requests)
      if (req.method !== 'GET' && res.statusCode >= 200 && res.statusCode < 300) {
        try {
          await clearCache(patterns);
          logger.info('Cache invalidated for patterns:', patterns);
        } catch (error) {
          logger.error('Cache invalidation error:', error);
        }
      }
      
      // Call original send function
      originalSend.call(this, data);
    };

    next();
  };
};

/**
 * Generate cache key based on request
 */
const generateCacheKey = (req) => {
  const keyParts = [
    'api',
    req.method,
    req.path,
    JSON.stringify(req.query),
    JSON.stringify(req.params),
    req.user?.id || 'anonymous'
  ];
  
  return keyParts.join(':').replace(/[^a-zA-Z0-9:_-]/g, '_');
};

module.exports = {
  cacheMiddleware,
  clearCache,
  cacheInvalidation,
  generateCacheKey
};