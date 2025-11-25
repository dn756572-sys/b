const { connectDatabase, getPool, closeDatabase, dbUtils } = require('../../config/database/sqlserver.config');
const logger = require('../logger/app-logger');

module.exports = {
  connectDatabase,
  getPool,
  closeDatabase,
  dbUtils
};