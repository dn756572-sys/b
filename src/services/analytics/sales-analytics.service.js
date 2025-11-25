const sql = require('../../config/database/sqlserver.config');

class SalesAnalyticsService {
  static async getSalesOverview(timeRange = 'month') {
    const pool = await sql;
    
    let dateCondition = '';
    switch (timeRange) {
      case 'today':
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
        COUNT(*) as TotalOrders,
        SUM(FinalAmount) as TotalRevenue,
        AVG(FinalAmount) as AverageOrderValue,
        COUNT(DISTINCT UserID) as UniqueCustomers,
        SUM(DiscountAmount) as TotalDiscounts
      FROM Orders 
      ${dateCondition}
        AND OrderStatus IN ('Delivered', 'Shipped', 'Processing')
    `);
    
    return result.recordset[0];
  }

  static async getSalesTrends(timeRange = 'month') {
    const pool = await sql;
    
    let groupBy = '';
    let dateFormat = '';
    
    switch (timeRange) {
      case 'today':
        groupBy = 'DATEPART(HOUR, OrderDate)';
        dateFormat = 'HH:00';
        break;
      case 'week':
      case 'month':
        groupBy = 'CAST(OrderDate AS DATE)';
        dateFormat = 'MMM dd';
        break;
      case 'year':
        groupBy = 'DATEPART(MONTH, OrderDate)';
        dateFormat = 'MMM';
        break;
    }
    
    const result = await pool.request().query(`
      SELECT 
        ${groupBy} as Period,
        FORMAT(OrderDate, '${dateFormat}') as PeriodLabel,
        COUNT(*) as OrderCount,
        SUM(FinalAmount) as Revenue,
        AVG(FinalAmount) as AverageOrderValue
      FROM Orders 
      WHERE OrderDate >= DATEADD(${timeRange === 'today' ? 'DAY' : timeRange.toUpperCase()}, 
                              ${timeRange === 'today' ? 0 : -1}, 
                              ${timeRange === 'today' ? 'GETDATE()' : `DATEADD(${timeRange === 'year' ? 'YEAR' : 'DAY'}, 1, GETDATE())`})
        AND OrderStatus IN ('Delivered', 'Shipped', 'Processing')
      GROUP BY ${groupBy}, FORMAT(OrderDate, '${dateFormat}')
      ORDER BY Period
    `);
    
    return result.recordset;
  }

  static async getTopSellingBooks(limit = 10, timeRange = 'month') {
    const pool = await sql;
    
    let dateCondition = '';
    switch (timeRange) {
      case 'week':
        dateCondition = 'AND o.OrderDate >= DATEADD(DAY, -7, GETDATE())';
        break;
      case 'month':
        dateCondition = 'AND o.OrderDate >= DATEADD(MONTH, -1, GETDATE())';
        break;
      case 'year':
        dateCondition = 'AND o.OrderDate >= DATEADD(YEAR, -1, GETDATE())';
        break;
    }
    
    const result = await pool.request()
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT TOP (@Limit)
          b.BookID,
          b.Title,
          b.ISBN13,
          p.PublisherName,
          SUM(oi.Quantity) as TotalSold,
          SUM(oi.TotalPrice) as TotalRevenue,
          AVG(oi.UnitPrice) as AveragePrice
        FROM OrderItems oi
        INNER JOIN Orders o ON oi.OrderID = o.OrderID
        INNER JOIN BookVariants bv ON oi.VariantID = bv.VariantID
        INNER JOIN Books b ON bv.BookID = b.BookID
        INNER JOIN Publishers p ON b.PublisherID = p.PublisherID
        WHERE o.OrderStatus IN ('Delivered', 'Shipped', 'Processing')
          ${dateCondition}
        GROUP BY b.BookID, b.Title, b.ISBN13, p.PublisherName
        ORDER BY TotalSold DESC, TotalRevenue DESC
      `);
    
    return result.recordset;
  }

  static async getCustomerAnalytics() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        -- Customer Segments
        COUNT(DISTINCT o.UserID) as TotalCustomers,
        COUNT(DISTINCT CASE WHEN o.OrderCount >= 3 THEN o.UserID END) as LoyalCustomers,
        COUNT(DISTINCT CASE WHEN o.LastOrderDate < DATEADD(MONTH, -3, GETDATE()) THEN o.UserID END) as InactiveCustomers,
        
        -- Order Patterns
        AVG(o.OrderCount) as AvgOrdersPerCustomer,
        AVG(o.TotalSpent) as AvgCustomerValue,
        MAX(o.OrderCount) as MaxOrdersPerCustomer
        
      FROM (
        SELECT 
          UserID,
          COUNT(*) as OrderCount,
          SUM(FinalAmount) as TotalSpent,
          MAX(OrderDate) as LastOrderDate
        FROM Orders 
        WHERE OrderStatus IN ('Delivered', 'Shipped', 'Processing')
        GROUP BY UserID
      ) o
    `);
    
    return result.recordset[0];
  }

  static async getInventoryTurnover() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        b.BookID,
        b.Title,
        b.ISBN13,
        SUM(bv.StockQuantity) as CurrentStock,
        COALESCE(SUM(oi.Quantity), 0) as MonthlySales,
        CASE 
          WHEN SUM(bv.StockQuantity) = 0 THEN 0
          ELSE COALESCE(SUM(oi.Quantity), 0) / SUM(bv.StockQuantity) 
        END as TurnoverRatio,
        CASE 
          WHEN COALESCE(SUM(oi.Quantity), 0) = 0 THEN 'Slow Moving'
          WHEN COALESCE(SUM(oi.Quantity), 0) / SUM(bv.StockQuantity) > 0.5 THEN 'Fast Moving'
          ELSE 'Normal'
        END as MovementCategory
        
      FROM Books b
      INNER JOIN BookVariants bv ON b.BookID = bv.BookID
      LEFT JOIN OrderItems oi ON bv.VariantID = oi.VariantID
        AND oi.OrderID IN (
          SELECT OrderID FROM Orders 
          WHERE OrderDate >= DATEADD(MONTH, -1, GETDATE())
          AND OrderStatus IN ('Delivered', 'Shipped', 'Processing')
        )
      WHERE b.IsActive = 1
        AND bv.IsAvailable = 1
      GROUP BY b.BookID, b.Title, b.ISBN13
      ORDER BY TurnoverRatio DESC
    `);
    
    return result.recordset;
  }
}

module.exports = SalesAnalyticsService;