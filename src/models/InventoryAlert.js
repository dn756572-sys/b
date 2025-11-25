const sql = require('../config/database/sqlserver.config');

class InventoryAlert {
  static async create(alertData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('VariantID', sql.Int, alertData.VariantID)
      .input('AlertType', sql.VarChar(20), alertData.AlertType)
      .input('CurrentStock', sql.Int, alertData.CurrentStock)
      .input('Threshold', sql.Int, alertData.Threshold)
      .query(`
        INSERT INTO InventoryAlerts (VariantID, AlertType, CurrentStock, Threshold)
        OUTPUT INSERTED.*
        VALUES (@VariantID, @AlertType, @CurrentStock, @Threshold)
      `);
    
    return result.recordset[0];
  }

  static async getActiveAlerts() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        ia.*,
        bv.BookID,
        b.Title,
        b.ISBN13,
        b.CoverImageURL,
        bv.VariantType,
        bv.Condition,
        u.FirstName + ' ' + u.LastName as ResolvedByName
      FROM InventoryAlerts ia
      INNER JOIN BookVariants bv ON ia.VariantID = bv.VariantID
      INNER JOIN Books b ON bv.BookID = b.BookID
      LEFT JOIN Users u ON ia.ResolvedBy = u.UserID
      WHERE ia.IsResolved = 0
      ORDER BY 
        CASE ia.AlertType
          WHEN 'OutOfStock' THEN 1
          WHEN 'LowStock' THEN 2
          WHEN 'OverStock' THEN 3
          ELSE 4
        END,
        ia.CreatedAt DESC
    `);
    
    return result.recordset;
  }

  static async resolveAlert(alertId, resolvedBy, resolutionNotes = '') {
    const pool = await sql;
    
    const result = await pool.request()
      .input('AlertID', sql.Int, alertId)
      .input('ResolvedBy', sql.Int, resolvedBy)
      .input('ResolutionNotes', sql.NVarChar(500), resolutionNotes)
      .query(`
        UPDATE InventoryAlerts 
        SET IsResolved = 1,
            ResolvedBy = @ResolvedBy,
            ResolvedAt = GETDATE(),
            ResolutionNotes = @ResolutionNotes
        OUTPUT INSERTED.*
        WHERE AlertID = @AlertID
      `);
    
    return result.recordset[0];
  }

  static async checkAndCreateAlerts() {
    const pool = await sql;
    
    // Check for low stock alerts
    const lowStockResult = await pool.request().query(`
      INSERT INTO InventoryAlerts (VariantID, AlertType, CurrentStock, Threshold)
      SELECT 
        bv.VariantID,
        CASE 
          WHEN bv.StockQuantity = 0 THEN 'OutOfStock'
          ELSE 'LowStock'
        END as AlertType,
        bv.StockQuantity as CurrentStock,
        bv.ReorderLevel as Threshold
      FROM BookVariants bv
      INNER JOIN Books b ON bv.BookID = b.BookID
      WHERE bv.IsAvailable = 1
        AND b.IsActive = 1
        AND bv.StockQuantity <= bv.ReorderLevel
        AND NOT EXISTS (
          SELECT 1 FROM InventoryAlerts ia 
          WHERE ia.VariantID = bv.VariantID 
          AND ia.AlertType IN ('LowStock', 'OutOfStock')
          AND ia.IsResolved = 0
        )
    `);
    
    // Check for overstock alerts
    const overStockResult = await pool.request().query(`
      INSERT INTO InventoryAlerts (VariantID, AlertType, CurrentStock, Threshold)
      SELECT 
        bv.VariantID,
        'OverStock' as AlertType,
        bv.StockQuantity as CurrentStock,
        bv.MaxStockLevel as Threshold
      FROM BookVariants bv
      INNER JOIN Books b ON bv.BookID = b.BookID
      WHERE bv.IsAvailable = 1
        AND b.IsActive = 1
        AND bv.StockQuantity > bv.MaxStockLevel
        AND NOT EXISTS (
          SELECT 1 FROM InventoryAlerts ia 
          WHERE ia.VariantID = bv.VariantID 
          AND ia.AlertType = 'OverStock'
          AND ia.IsResolved = 0
        )
    `);
    
    return {
      lowStockAlerts: lowStockResult.rowsAffected[0],
      overStockAlerts: overStockResult.rowsAffected[0]
    };
  }

  static async getAlertStats() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        AlertType,
        COUNT(*) as TotalCount,
        COUNT(CASE WHEN IsResolved = 0 THEN 1 END) as ActiveCount,
        COUNT(CASE WHEN IsResolved = 1 THEN 1 END) as ResolvedCount
      FROM InventoryAlerts
      WHERE CreatedAt >= DATEADD(DAY, -30, GETDATE())
      GROUP BY AlertType
      ORDER BY TotalCount DESC
    `);
    
    return result.recordset;
  }
}

module.exports = InventoryAlert;