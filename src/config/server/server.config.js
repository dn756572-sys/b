const serverConfig = {
  environment: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 5000,
  serverUrl: process.env.SERVER_URL || 'http://localhost:5000',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  
  // Security
  jwtSecret: process.env.JWT_SECRET || 'university-bookstore-secret-key',
  jwtExpire: process.env.JWT_EXPIRE || '30d',
  bcryptRounds: 12,

  // Rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000 // limit each IP to 1000 requests per windowMs
  },

  // Upload limits
  upload: {
    fileSize: 10 * 1024 * 1024, // 10MB
    fileCount: 5
  },

  // CORS
  cors: require('./cors.config.js')
};

module.exports = serverConfig;