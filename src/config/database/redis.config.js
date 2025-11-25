const redis = require('redis');
const logger = require('../../utils/logger/app-logger');

const redisConfig = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  socket: {
    connectTimeout: 60000,
    lazyConnect: true,
  },
  password: process.env.REDIS_PASSWORD,
  database: parseInt(process.env.REDIS_DB) || 0
};

let redisClient;

const createRedisClient = async () => {
  try {
    redisClient = redis.createClient(redisConfig);

    redisClient.on('connect', () => {
      logger.info('Redis client connected');
    });

    redisClient.on('error', (err) => {
      logger.error('Redis client error:', err);
    });

    redisClient.on('end', () => {
      logger.info('Redis client disconnected');
    });

    await redisClient.connect();
    return redisClient;
  } catch (error) {
    logger.error('Failed to create Redis client:', error);
    throw error;
  }
};

const getRedisClient = () => {
  if (!redisClient) {
    throw new Error('Redis client not initialized. Call createRedisClient first.');
  }
  return redisClient;
};

const closeRedisClient = async () => {
  if (redisClient) {
    await redisClient.quit();
    logger.info('Redis client closed');
  }
};

// Redis utility functions
const redisUtils = {
  // Cache data with expiration
  async set(key, value, expirationSeconds = 3600) {
    const client = getRedisClient();
    const serializedValue = typeof value === 'object' ? JSON.stringify(value) : value;
    await client.set(key, serializedValue, {
      EX: expirationSeconds
    });
  },

  // Get cached data
  async get(key) {
    const client = getRedisClient();
    const value = await client.get(key);
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  },

  // Delete cache
  async del(key) {
    const client = getRedisClient();
    await client.del(key);
  },

  // Check if key exists
  async exists(key) {
    const client = getRedisClient();
    return await client.exists(key);
  },

  // Set multiple keys
  async mset(data, expirationSeconds = 3600) {
    const client = getRedisClient();
    const pipeline = client.multi();
    
    Object.entries(data).forEach(([key, value]) => {
      const serializedValue = typeof value === 'object' ? JSON.stringify(value) : value;
      pipeline.set(key, serializedValue, {
        EX: expirationSeconds
      });
    });
    
    await pipeline.exec();
  },

  // Get multiple keys
  async mget(keys) {
    const client = getRedisClient();
    const values = await client.mGet(keys);
    
    return values.map(value => {
      try {
        return value ? JSON.parse(value) : null;
      } catch {
        return value;
      }
    });
  },

  // Increment counter
  async incr(key) {
    const client = getRedisClient();
    return await client.incr(key);
  },

  // Add to set
  async sadd(key, members) {
    const client = getRedisClient();
    await client.sAdd(key, members);
  },

  // Get set members
  async smembers(key) {
    const client = getRedisClient();
    return await client.sMembers(key);
  },

  // Add to sorted set
  async zadd(key, score, member) {
    const client = getRedisClient();
    await client.zAdd(key, { score, value: member });
  },

  // Get sorted set range
  async zrange(key, start, stop) {
    const client = getRedisClient();
    return await client.zRange(key, start, stop);
  }
};

module.exports = {
  redisConfig,
  createRedisClient,
  getRedisClient,
  closeRedisClient,
  redisUtils
};