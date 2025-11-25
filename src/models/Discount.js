const sql = require('../config/database/sqlserver.config');

class Discount {
  static async create(discountData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('DiscountCode', sql.VarChar(50), discountData.DiscountCode)
      .input('DiscountType', sql.VarChar(20), discountData.DiscountType)
      .input('DiscountValue', sql.Decimal(10,2), discountData.DiscountValue)
      .input('MinimumOrderAmount', sql.Decimal(10,2), discountData.MinimumOrderAmount || 0)
      .input('MaximumDiscountAmount', sql.Decimal(10,2), discountData.MaximumDiscountAmount)
      .input('ValidFrom', sql.DateTime2, discountData.ValidFrom)
      .input('ValidTo', sql.DateTime2, discountData.ValidTo)
      .input('UsageLimit', sql.Int, discountData.UsageLimit)
      .input('IsSingleUse', sql.Bit, discountData.IsSingleUse || 0)
      .input('ApplicableTo', sql.VarChar(20), discountData.ApplicableTo || 'All')
      .input('CreatedBy', sql.Int, discountData.CreatedBy)
      .query(`
        INSERT INTO Discounts (
          DiscountCode, DiscountType, DiscountValue, MinimumOrderAmount, MaximumDiscountAmount,
          ValidFrom, ValidTo, UsageLimit, IsSingleUse, ApplicableTo, CreatedBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @DiscountCode, @DiscountType, @DiscountValue, @MinimumOrderAmount, @MaximumDiscountAmount,
          @ValidFrom, @ValidTo, @UsageLimit, @IsSingleUse, @ApplicableTo, @CreatedBy
        )
      `);
    
    return result.recordset[0];
  }

  static async findByCode(discountCode) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('DiscountCode', sql.VarChar(50), discountCode)
      .query(`
        SELECT d.*,
               (SELECT COUNT(*) FROM DiscountUsage du WHERE du.DiscountID = d.DiscountID) as UsedCount
        FROM Discounts d
        WHERE d.DiscountCode = @DiscountCode 
          AND d.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async validateDiscount(discountCode, userId, orderAmount) {
    const pool = await sql;
    const discount = await this.findByCode(discountCode);
    
    if (!discount) {
      throw new Error('Discount code not found');
    }
    
    const now = new Date();
    if (now < discount.ValidFrom || now > discount.ValidTo) {
      throw new Error('Discount code is expired');
    }
    
    if (discount.UsageLimit && discount.UsedCount >= discount.UsageLimit) {
      throw new Error('Discount code usage limit reached');
    }
    
    if (discount.MinimumOrderAmount && orderAmount < discount.MinimumOrderAmount) {
      throw new Error(`Minimum order amount of ${discount.MinimumOrderAmount} required`);
    }
    
    // Check if single use and already used by user
    if (discount.IsSingleUse) {
      const usageCheck = await pool.request()
        .input('DiscountID', sql.Int, discount.DiscountID)
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT UsageID FROM DiscountUsage 
          WHERE DiscountID = @DiscountID AND UserID = @UserID
        `);
      
      if (usageCheck.recordset.length > 0) {
        throw new Error('Discount code can only be used once per user');
      }
    }
    
    // Check student discounts
    if (discount.ApplicableTo === 'Students') {
      const studentCheck = await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT s.StudentID FROM Students s
          WHERE s.StudentID = @UserID
        `);
      
      if (studentCheck.recordset.length === 0) {
        throw new Error('Discount code is only available for students');
      }
    }
    
    return discount;
  }

  static async calculateDiscountAmount(discount, orderAmount) {
    let discountAmount = 0;
    
    if (discount.DiscountType === 'Percentage') {
      discountAmount = orderAmount * (discount.DiscountValue / 100);
    } else if (discount.DiscountType === 'Fixed') {
      discountAmount = discount.DiscountValue;
    }
    
    // Apply maximum discount limit
    if (discount.MaximumDiscountAmount && discountAmount > discount.MaximumDiscountAmount) {
      discountAmount = discount.MaximumDiscountAmount;
    }
    
    return Math.min(discountAmount, orderAmount);
  }

  static async recordUsage(discountId, orderId, userId, discountAmount) {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // Record discount usage
      const usageRequest = new sql.Request(transaction);
      usageRequest.input('DiscountID', sql.Int, discountId);
      usageRequest.input('OrderID', sql.Int, orderId);
      usageRequest.input('UserID', sql.Int, userId);
      usageRequest.input('DiscountAmount', sql.Decimal(10,2), discountAmount);
      
      await usageRequest.query(`
        INSERT INTO DiscountUsage (DiscountID, OrderID, UserID, DiscountAmount)
        VALUES (@DiscountID, @OrderID, @UserID, @DiscountAmount)
      `);
      
      // Update discount used count
      const updateRequest = new sql.Request(transaction);
      updateRequest.input('DiscountID', sql.Int, discountId);
      
      await updateRequest.query(`
        UPDATE Discounts 
        SET UsedCount = UsedCount + 1,
            UpdatedAt = GETDATE()
        WHERE DiscountID = @DiscountID
      `);
      
      await transaction.commit();
      return true;
      
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async getActiveDiscounts() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT d.*,
             (SELECT COUNT(*) FROM DiscountUsage du WHERE du.DiscountID = d.DiscountID) as UsedCount
      FROM Discounts d
      WHERE d.IsActive = 1
        AND d.ValidFrom <= GETDATE()
        AND d.ValidTo >= GETDATE()
        AND (d.UsageLimit IS NULL OR d.UsedCount < d.UsageLimit)
      ORDER BY d.DiscountType, d.DiscountValue DESC
    `);
    
    return result.recordset;
  }
}

module.exports = Discount;