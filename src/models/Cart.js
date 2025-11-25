const { dbUtils, sql, getPool } = require('../config/database/sqlserver.config');
const logger = require('../utils/logger/app-logger');

class Cart {
  static async getOrCreateCart(userId) {
    try {
      const pool = await getPool();
      
      let result = await pool.request()
        .input('UserID', sql.Int, userId)
        .query('SELECT * FROM ShoppingCart WHERE UserID = @UserID');
      
      let cart = result.recordset[0];
      
      if (!cart) {
        result = await pool.request()
          .input('UserID', sql.Int, userId)
          .query(`
            INSERT INTO ShoppingCart (UserID)
            OUTPUT INSERTED.*
            VALUES (@UserID)
          `);
        cart = result.recordset[0];
      }
      
      return cart;
    } catch (error) {
      logger.error('Error getting or creating cart:', error);
      throw error;
    }
  }

  static async addItem(userId, variantId, quantity = 1) {
    try {
      const pool = await getPool();
      const transaction = new sql.Transaction(pool);
      
      await transaction.begin();
      
      const cart = await this.getOrCreateCart(userId);
      
      const variantRequest = new sql.Request(transaction);
      variantRequest.input('VariantID', sql.Int, variantId);
      const variantResult = await variantRequest.query(`
        SELECT bv.*, b.BookID, b.Title, b.CoverImageURL
        FROM BookVariants bv
        INNER JOIN Books b ON bv.BookID = b.BookID
        WHERE bv.VariantID = @VariantID AND bv.IsAvailable = 1 AND bv.StockQuantity >= @Quantity
      `);
      
      if (variantResult.recordset.length === 0) {
        throw new Error('Variant not available or insufficient stock');
      }
      
      const variant = variantResult.recordset[0];
      
      const existingItemRequest = new sql.Request(transaction);
      existingItemRequest.input('CartID', sql.Int, cart.CartID);
      existingItemRequest.input('VariantID', sql.Int, variantId);
      const existingItemResult = await existingItemRequest.query(`
        SELECT * FROM CartItems 
        WHERE CartID = @CartID AND VariantID = @VariantID
      `);
      
      if (existingItemResult.recordset.length > 0) {
        const updateRequest = new sql.Request(transaction);
        updateRequest.input('CartItemID', sql.Int, existingItemResult.recordset[0].CartItemID);
        updateRequest.input('Quantity', sql.Int, quantity);
        
        await updateRequest.query(`
          UPDATE CartItems 
          SET Quantity = Quantity + @Quantity, UpdatedAt = GETDATE()
          WHERE CartItemID = @CartItemID
        `);
      } else {
        const insertRequest = new sql.Request(transaction);
        insertRequest.input('CartID', sql.Int, cart.CartID);
        insertRequest.input('VariantID', sql.Int, variantId);
        insertRequest.input('Quantity', sql.Int, quantity);
        insertRequest.input('UnitPrice', sql.Decimal(10,2), variant.Price);
        
        await insertRequest.query(`
          INSERT INTO CartItems (CartID, VariantID, Quantity, UnitPrice)
          VALUES (@CartID, @VariantID, @Quantity, @UnitPrice)
        `);
      }
      
      await transaction.commit();
      return await this.getCartWithItems(userId);
      
    } catch (error) {
      await transaction.rollback();
      logger.error('Error adding item to cart:', error);
      throw error;
    }
  }

  static async getCartWithItems(userId) {
    try {
      const pool = await getPool();
      
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT 
            c.CartID,
            ci.CartItemID,
            ci.VariantID,
            ci.Quantity,
            ci.UnitPrice,
            bv.BookID,
            b.Title,
            b.CoverImageURL,
            bv.VariantType,
            bv.Condition,
            bv.StockQuantity,
            (ci.Quantity * ci.UnitPrice) as TotalPrice
          FROM ShoppingCart c
          LEFT JOIN CartItems ci ON c.CartID = ci.CartID
          LEFT JOIN BookVariants bv ON ci.VariantID = bv.VariantID
          LEFT JOIN Books b ON bv.BookID = b.BookID
          WHERE c.UserID = @UserID
          ORDER BY ci.AddedAt DESC
        `);
      
      const items = result.recordset.filter(row => row.CartItemID !== null);
      
      const cart = {
        CartID: result.recordset[0]?.CartID,
        items: items,
        totalItems: items.reduce((sum, item) => sum + (item.Quantity || 0), 0),
        subtotal: items.reduce((sum, item) => sum + (item.TotalPrice || 0), 0)
      };
      
      return cart;
    } catch (error) {
      logger.error('Error getting cart with items:', error);
      throw error;
    }
  }

  static async updateItemQuantity(userId, variantId, quantity) {
    try {
      const pool = await getPool();
      
      if (quantity <= 0) {
        return await this.removeItem(userId, variantId);
      }
      
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .input('VariantID', sql.Int, variantId)
        .input('Quantity', sql.Int, quantity)
        .query(`
          UPDATE ci
          SET ci.Quantity = @Quantity, ci.UpdatedAt = GETDATE()
          FROM CartItems ci
          INNER JOIN ShoppingCart c ON ci.CartID = c.CartID
          WHERE c.UserID = @UserID AND ci.VariantID = @VariantID
        `);
      
      return result.rowsAffected[0] > 0;
    } catch (error) {
      logger.error('Error updating cart item quantity:', error);
      throw error;
    }
  }

  static async removeItem(userId, variantId) {
    try {
      const pool = await getPool();
      
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .input('VariantID', sql.Int, variantId)
        .query(`
          DELETE ci
          FROM CartItems ci
          INNER JOIN ShoppingCart c ON ci.CartID = c.CartID
          WHERE c.UserID = @UserID AND ci.VariantID = @VariantID
        `);
      
      return result.rowsAffected[0] > 0;
    } catch (error) {
      logger.error('Error removing item from cart:', error);
      throw error;
    }
  }

  static async clearCart(userId) {
    try {
      const pool = await getPool();
      
      await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          DELETE ci
          FROM CartItems ci
          INNER JOIN ShoppingCart c ON ci.CartID = c.CartID
          WHERE c.UserID = @UserID
        `);
      
      return true;
    } catch (error) {
      logger.error('Error clearing cart:', error);
      throw error;
    }
  }

  static async getCartSummary(userId) {
    try {
      const pool = await getPool();
      
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT 
            COUNT(ci.CartItemID) as ItemCount,
            SUM(ci.Quantity) as TotalQuantity,
            SUM(ci.Quantity * ci.UnitPrice) as Subtotal
          FROM ShoppingCart c
          LEFT JOIN CartItems ci ON c.CartID = ci.CartID
          WHERE c.UserID = @UserID
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error getting cart summary:', error);
      throw error;
    }
  }
}

module.exports = Cart;