const sql = require('mssql');
const logger = require('../../utils/logger/app-logger');

const dbConfig = {
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_NAME || 'UniversityBookstore',
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || '123456',
  port: parseInt(process.env.DB_PORT) || 1433,
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: true,
    enableArithAbort: true,
    connectTimeout: 30000,
    requestTimeout: 30000
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

let poolPromise;

const getPool = async () => {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(dbConfig)
      .connect()
      .then(pool => {
        logger.info('✅ Connected to SQL Server successfully');
        return pool;
      })
      .catch(err => {
        logger.error('❌ Database connection failed:', err);
        throw err;
      });
  }
  return poolPromise;
};

const dbUtils = {
  mapPagination: (page = 1, limit = 10) => {
    const offset = (page - 1) * limit;
    return { offset, limit };
  },

  buildWhereClause: (filters, alias = '') => {
    const conditions = [];
    const params = {};
    
    Object.keys(filters).forEach((key, index) => {
      if (filters[key] !== undefined && filters[key] !== null && filters[key] !== '') {
        const paramName = `param${index}`;
        conditions.push(`${alias ? alias + '.' : ''}${key} = @${paramName}`);
        params[paramName] = filters[key];
      }
    });
    
    return {
      where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
      params
    };
  },

  executeStoredProcedure: async (procedureName, params = {}) => {
    const pool = await getPool();
    const request = pool.request();
    
    Object.keys(params).forEach(key => {
      request.input(key, params[key]);
    });
    
    const result = await request.execute(procedureName);
    return result.recordset;
  },

  executeQuery: async (query, params = {}) => {
    const pool = await getPool();
    const request = pool.request();
    
    Object.keys(params).forEach(key => {
      request.input(key, params[key]);
    });
    
    const result = await request.query(query);
    return result;
  }
};

const testConnection = async () => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT @@VERSION as version');
    logger.info('✅ Database connection test successful');
    return true;
  } catch (error) {
    logger.error('❌ Database connection test failed:', error);
    return false;
  }
};

module.exports = {
  sql,
  dbUtils,
  getPool,
  testConnection
};