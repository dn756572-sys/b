const sql = require('../config/database/sqlserver.config');

class Admin {
  static async create(adminData) {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // First create user
      const userRequest = new sql.Request(transaction);
      userRequest.input('UniversityID', sql.Int, adminData.UniversityID);
      userRequest.input('UserCode', sql.VarChar(50), adminData.AdminCode);
      userRequest.input('Email', sql.VarChar(255), adminData.Email);
      userRequest.input('PasswordHash', sql.VarChar(255), adminData.PasswordHash);
      userRequest.input('FirstName', sql.NVarChar(100), adminData.FirstName);
      userRequest.input('LastName', sql.NVarChar(100), adminData.LastName);
      userRequest.input('Phone', sql.VarChar(20), adminData.Phone);
      userRequest.input('UserType', sql.VarChar(20), 'Admin');
      
      const userResult = await userRequest.query(`
        INSERT INTO Users (UniversityID, UserCode, Email, PasswordHash, FirstName, LastName, Phone, UserType)
        OUTPUT INSERTED.*
        VALUES (@UniversityID, @UserCode, @Email, @PasswordHash, @FirstName, @LastName, @Phone, @UserType)
      `);
      
      const user = userResult.recordset[0];
      
      await transaction.commit();
      return user;
      
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async getDashboardStats() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        -- User Statistics
        (SELECT COUNT(*) FROM Users WHERE IsActive = 1) as TotalUsers,
        (SELECT COUNT(*) FROM Users WHERE UserType = 'Student' AND IsActive = 1) as TotalStudents,
        (SELECT COUNT(*) FROM Users WHERE UserType = 'Faculty' AND IsActive = 1) as TotalFaculty,
        
        -- Book Statistics
        (SELECT COUNT(*) FROM Books WHERE IsActive = 1) as TotalBooks,
        (SELECT COUNT(*) FROM BookVariants WHERE IsAvailable = 1) as TotalVariants,
        (SELECT COUNT(*) FROM BookVariants WHERE StockQuantity = 0 AND IsAvailable = 1) as OutOfStockItems,
        
        -- Order Statistics
        (SELECT COUNT(*) FROM Orders WHERE CAST(OrderDate AS DATE) = CAST(GETDATE() AS DATE)) as TodayOrders,
        (SELECT COUNT(*) FROM Orders WHERE OrderStatus = 'Pending') as PendingOrders,
        (SELECT SUM(FinalAmount) FROM Orders WHERE CAST(OrderDate AS DATE) = CAST(GETDATE() AS DATE)) as TodayRevenue,
        
        -- Inventory Alerts
        (SELECT COUNT(*) FROM InventoryAlerts WHERE IsResolved = 0) as ActiveAlerts,
        
        -- Review Statistics
        (SELECT COUNT(*) FROM Reviews WHERE IsApproved = 0) as PendingReviews
    `);
    
    return result.recordset[0];
  }

  static async getSalesAnalytics(timeRange = 'month') {
    const pool = await sql;
    
    let dateCondition = '';
    switch (timeRange) {
      case 'day':
        dateCondition = 'WHERE CAST(OrderDate AS DATE) = CAST(GETDATE() AS DATE)';
        break;
      case 'week':
        dateCondition = 'WHERE OrderDate >= DATEADD(DAY, -7, GETDATE())';
        break;
      case 'month':
        dateCondition = 'WHERE OrderDate >= DATEADD(MONTH, -1, GETDATE())';
        break;
      case 'year':
        dateCondition = 'WHERE OrderDate >= DATEADD(YEAR, -1, GETDATE())';
        break;
    }
    
    const result = await pool.request().query(`
      SELECT 
        -- Daily/Weekly/Monthly Sales
        CAST(OrderDate AS DATE) as SaleDate,
        COUNT(*) as OrderCount,
        SUM(FinalAmount) as TotalRevenue,
        AVG(FinalAmount) as AverageOrderValue
        
      FROM Orders 
      ${dateCondition}
        AND OrderStatus IN ('Delivered', 'Shipped', 'Processing')
      GROUP BY CAST(OrderDate AS DATE)
      ORDER BY SaleDate
    `);
    
    return result.recordset;
  }

  static async getInventoryReport() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        b.BookID,
        b.Title,
        b.ISBN13,
        p.PublisherName,
        bv.VariantType,
        bv.Condition,
        bv.StockQuantity,
        bv.ReorderLevel,
        bv.MaxStockLevel,
        CASE 
          WHEN bv.StockQuantity = 0 THEN 'Out of Stock'
          WHEN bv.StockQuantity <= bv.ReorderLevel THEN 'Low Stock'
          WHEN bv.StockQuantity > bv.MaxStockLevel THEN 'Overstock'
          ELSE 'Normal'
        END as StockStatus,
        (SELECT SUM(oi.Quantity) FROM OrderItems oi 
         INNER JOIN Orders o ON oi.OrderID = o.OrderID 
         WHERE oi.VariantID = bv.VariantID 
         AND o.OrderDate >= DATEADD(MONTH, -1, GETDATE())) as MonthlySales
        
      FROM Books b
      INNER JOIN BookVariants bv ON b.BookID = bv.BookID
      INNER JOIN Publishers p ON b.PublisherID = p.PublisherID
      WHERE b.IsActive = 1
        AND bv.IsAvailable = 1
      ORDER BY 
        CASE 
          WHEN bv.StockQuantity = 0 THEN 1
          WHEN bv.StockQuantity <= bv.ReorderLevel THEN 2
          ELSE 3
        END,
        bv.StockQuantity ASC
    `);
    
    return result.recordset;
  }

  static async getUserActivityLogs(page = 1, limit = 50) {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    const result = await pool.request()
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT 
          al.*,
          u.FirstName + ' ' + u.LastName as UserName,
          u.UserType
        FROM AuditLogs al
        LEFT JOIN Users u ON al.UserID = u.UserID
        ORDER BY al.Timestamp DESC
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }
}

module.exports = Admin;