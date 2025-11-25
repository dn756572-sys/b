const { dbUtils, sql, getPool } = require('../config/database/sqlserver.config');
const { responseHelper } = require('../utils/helpers/response-helper');

const databaseController = {
  // Kiểm tra kết nối và các bảng cơ bản
  testConnection: async (req, res) => {
    try {
      const pool = await getPool();
      
      // Kiểm tra các bảng chính
      const tables = [
        'Universities', 'Departments', 'Users', 'Books', 
        'Categories', 'Publishers', 'Orders', 'Courses'
      ];
      
      const tableStatus = [];
      
      for (const table of tables) {
        try {
          const result = await pool.request().query(`SELECT COUNT(*) as count FROM ${table}`);
          tableStatus.push({
            table: table,
            records: result.recordset[0].count,
            status: '✅ Connected'
          });
        } catch (error) {
          tableStatus.push({
            table: table,
            records: 0,
            status: '❌ Error: ' + error.message
          });
        }
      }
      
      responseHelper.success(res, {
        message: 'Database connection test completed',
        database: process.env.DB_NAME || 'UniversityBookstore',
        server: process.env.DB_SERVER || 'localhost',
        tables: tableStatus,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('Database connection test error:', error);
      responseHelper.error(res, 'Database test failed: ' + error.message, 500);
    }
  },

  // Kiểm tra dữ liệu mẫu
  checkSampleData: async (req, res) => {
    try {
      const pool = await getPool();
      
      // Kiểm tra dữ liệu Universities
      const universities = await pool.request().query(`
        SELECT UniversityID, UniversityCode, UniversityName 
        FROM Universities 
        WHERE IsActive = 1
      `);
      
      // Kiểm tra dữ liệu Categories
      const categories = await pool.request().query(`
        SELECT CategoryID, CategoryName, ParentCategoryID 
        FROM Categories 
        WHERE IsActive = 1
      `);
      
      responseHelper.success(res, {
        message: 'Sample data check completed',
        universities: {
          count: universities.recordset.length,
          data: universities.recordset
        },
        categories: {
          count: categories.recordset.length,
          data: categories.recordset
        }
      });
      
    } catch (error) {
      console.error('Sample data check error:', error);
      responseHelper.error(res, 'Sample data check failed: ' + error.message, 500);
    }
  },

  // Kiểm tra quan hệ giữa các bảng
  testRelationships: async (req, res) => {
    try {
      const pool = await getPool();
      
      // Test 1: Universities -> Departments
      const uniDept = await pool.request().query(`
        SELECT u.UniversityName, COUNT(d.DepartmentID) as DeptCount
        FROM Universities u
        LEFT JOIN Departments d ON u.UniversityID = d.UniversityID AND d.IsActive = 1
        WHERE u.IsActive = 1
        GROUP BY u.UniversityID, u.UniversityName
      `);
      
      // Test 2: Categories hierarchy
      const categoryHierarchy = await pool.request().query(`
        SELECT c1.CategoryName as ParentCategory, c2.CategoryName as ChildCategory
        FROM Categories c1
        RIGHT JOIN Categories c2 ON c1.CategoryID = c2.ParentCategoryID
        WHERE c2.IsActive = 1
        ORDER BY c1.CategoryName, c2.CategoryName
      `);
      
      responseHelper.success(res, {
        message: 'Database relationships test completed',
        universityDepartments: uniDept.recordset,
        categoryHierarchy: categoryHierarchy.recordset
      });
      
    } catch (error) {
      console.error('Relationships test error:', error);
      responseHelper.error(res, 'Relationships test failed: ' + error.message, 500);
    }
  },

  // Kiểm tra CRUD operations
  testCRUDOperations: async (req, res) => {
    try {
      const pool = await getPool();
      const testResults = [];
      
      // Test INSERT
      try {
        const insertResult = await pool.request()
          .input('CategoryName', sql.NVarChar(255), 'Test Category')
          .input('Description', sql.NVarChar(1000), 'Test category for database verification')
          .input('DisplayOrder', sql.Int, 999)
          .query(`
            INSERT INTO Categories (CategoryName, Description, DisplayOrder)
            OUTPUT INSERTED.CategoryID, INSERTED.CategoryName
            VALUES (@CategoryName, @Description, @DisplayOrder)
          `);
        
        testResults.push({
          operation: 'INSERT',
          status: '✅ Success',
          data: insertResult.recordset[0]
        });
        
        const newCategoryId = insertResult.recordset[0].CategoryID;
        
        // Test UPDATE
        const updateResult = await pool.request()
          .input('CategoryID', sql.Int, newCategoryId)
          .input('Description', sql.NVarChar(1000), 'Updated test category')
          .query(`
            UPDATE Categories 
            SET Description = @Description 
            WHERE CategoryID = @CategoryID
          `);
        
        testResults.push({
          operation: 'UPDATE',
          status: '✅ Success',
          affectedRows: updateResult.rowsAffected[0]
        });
        
        // Test SELECT
        const selectResult = await pool.request()
          .input('CategoryID', sql.Int, newCategoryId)
          .query('SELECT * FROM Categories WHERE CategoryID = @CategoryID');
        
        testResults.push({
          operation: 'SELECT',
          status: '✅ Success',
          data: selectResult.recordset[0]
        });
        
        // Test DELETE (cleanup)
        const deleteResult = await pool.request()
          .input('CategoryID', sql.Int, newCategoryId)
          .query('DELETE FROM Categories WHERE CategoryID = @CategoryID');
        
        testResults.push({
          operation: 'DELETE',
          status: '✅ Success',
          affectedRows: deleteResult.rowsAffected[0]
        });
        
      } catch (crudError) {
        testResults.push({
          operation: 'CRUD Operations',
          status: '❌ Failed',
          error: crudError.message
        });
      }
      
      responseHelper.success(res, {
        message: 'CRUD operations test completed',
        operations: testResults
      });
      
    } catch (error) {
      console.error('CRUD operations test error:', error);
      responseHelper.error(res, 'CRUD operations test failed: ' + error.message, 500);
    }
  }
};

module.exports = databaseController;