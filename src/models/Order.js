const { dbUtils, sql, getPool } = require('../config/database/sqlserver.config');
const logger = require('../utils/logger/app-logger');

class Order {
  static async create(orderData) {
    try {
      const pool = await getPool();
      const transaction = new sql.Transaction(pool);
      
      await transaction.begin();
      
      const orderNumber = await this.generateOrderNumber(transaction);
      
      const orderRequest = new sql.Request(transaction);
      orderRequest.input('OrderNumber', sql.VarChar(50), orderNumber);
      orderRequest.input('UserID', sql.Int, orderData.UserID);
      orderRequest.input('TotalAmount', sql.Decimal(12,2), orderData.TotalAmount);
      orderRequest.input('DiscountAmount', sql.Decimal(10,2), orderData.DiscountAmount || 0);
      orderRequest.input('TaxAmount', sql.Decimal(10,2), orderData.TaxAmount || 0);
      orderRequest.input('ShippingAmount', sql.Decimal(10,2), orderData.ShippingAmount || 0);
      orderRequest.input('FinalAmount', sql.Decimal(12,2), orderData.FinalAmount);
      orderRequest.input('PaymentMethod', sql.VarChar(50), orderData.PaymentMethod);
      orderRequest.input('ShippingAddressID', sql.Int, orderData.ShippingAddressID);
      orderRequest.input('Notes', sql.NVarChar(1000), orderData.Notes || null);
      
      const orderResult = await orderRequest.query(`
        INSERT INTO Orders (
          OrderNumber, UserID, TotalAmount, DiscountAmount, TaxAmount, 
          ShippingAmount, FinalAmount, PaymentMethod, ShippingAddressID, Notes
        )
        OUTPUT INSERTED.*
        VALUES (
          @OrderNumber, @UserID, @TotalAmount, @DiscountAmount, @TaxAmount,
          @ShippingAmount, @FinalAmount, @PaymentMethod, @ShippingAddressID, @Notes
        )
      `);
      
      const order = orderResult.recordset[0];
      
      for (const item of orderData.items) {
        const itemRequest = new sql.Request(transaction);
        itemRequest.input('OrderID', sql.Int, order.OrderID);
        itemRequest.input('VariantID', sql.Int, item.VariantID);
        itemRequest.input('Quantity', sql.Int, item.Quantity);
        itemRequest.input('UnitPrice', sql.Decimal(10,2), item.UnitPrice);
        itemRequest.input('DiscountAmount', sql.Decimal(10,2), item.DiscountAmount || 0);
        itemRequest.input('TotalPrice', sql.Decimal(10,2), item.TotalPrice);
        
        await itemRequest.query(`
          INSERT INTO OrderItems (OrderID, VariantID, Quantity, UnitPrice, DiscountAmount, TotalPrice)
          VALUES (@OrderID, @VariantID, @Quantity, @UnitPrice, @DiscountAmount, @TotalPrice)
        `);
        
        const inventoryRequest = new sql.Request(transaction);
        inventoryRequest.input('VariantID', sql.Int, item.VariantID);
        inventoryRequest.input('Quantity', sql.Int, item.Quantity);
        
        await inventoryRequest.query(`
          UPDATE BookVariants 
          SET StockQuantity = StockQuantity - @Quantity,
              UpdatedAt = GETDATE()
          WHERE VariantID = @VariantID
        `);
      }
      
      await transaction.commit();
      
      logger.info(`Order created successfully: ${order.OrderNumber}`);
      return order;
      
    } catch (error) {
      await transaction.rollback();
      logger.error('Error creating order:', error);
      throw error;
    }
  }

  static async generateOrderNumber(transaction) {
    const request = new sql.Request(transaction);
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    
    const result = await request.query(`
      SELECT COUNT(*) as Count FROM Orders 
      WHERE CAST(OrderDate AS DATE) = CAST(GETDATE() AS DATE)
    `);
    
    const sequence = (result.recordset[0].Count + 1).toString().padStart(4, '0');
    return `ORD-${year}${month}${day}-${sequence}`;
  }

  static async findById(orderId) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('OrderID', sql.Int, orderId)
        .query(`
          SELECT 
            o.*, 
            u.FirstName, u.LastName, u.Email, u.Phone,
            a.FullName as ShippingName, a.AddressLine1, a.AddressLine2, 
            a.City, a.State, a.Country, a.PostalCode,
            (SELECT COUNT(*) FROM OrderItems oi WHERE oi.OrderID = o.OrderID) as ItemCount
          FROM Orders o
          INNER JOIN Users u ON o.UserID = u.UserID
          LEFT JOIN Addresses a ON o.ShippingAddressID = a.AddressID
          WHERE o.OrderID = @OrderID
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error finding order by ID:', error);
      throw error;
    }
  }

  static async findByUserId(userId, page = 1, limit = 10) {
    try {
      const pool = await getPool();
      const { offset } = dbUtils.mapPagination(page, limit);
      
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit)
        .query(`
          SELECT 
            o.*,
            (SELECT COUNT(*) FROM OrderItems oi WHERE oi.OrderID = o.OrderID) as ItemCount,
            (SELECT SUM(oi.TotalPrice) FROM OrderItems oi WHERE oi.OrderID = o.OrderID) as ItemsTotal
          FROM Orders o
          WHERE o.UserID = @UserID
          ORDER BY o.OrderDate DESC
          OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
        `);
      
      return result.recordset;
    } catch (error) {
      logger.error('Error finding orders by user ID:', error);
      throw error;
    }
  }

  static async getOrderItems(orderId) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('OrderID', sql.Int, orderId)
        .query(`
          SELECT 
            oi.*,
            b.Title,
            b.ISBN13,
            b.CoverImageURL,
            bv.VariantType,
            bv.Condition
          FROM OrderItems oi
          INNER JOIN BookVariants bv ON oi.VariantID = bv.VariantID
          INNER JOIN Books b ON bv.BookID = b.BookID
          WHERE oi.OrderID = @OrderID
        `);
      
      return result.recordset;
    } catch (error) {
      logger.error('Error getting order items:', error);
      throw error;
    }
  }

  static async updateStatus(orderId, newStatus, changedBy, notes = '') {
    try {
      const pool = await getPool();
      const transaction = new sql.Transaction(pool);
      
      await transaction.begin();
      
      const currentRequest = new sql.Request(transaction);
      currentRequest.input('OrderID', sql.Int, orderId);
      const currentResult = await currentRequest.query(`
        SELECT OrderStatus FROM Orders WHERE OrderID = @OrderID
      `);
      
      const oldStatus = currentResult.recordset[0].OrderStatus;
      
      const updateRequest = new sql.Request(transaction);
      updateRequest.input('OrderID', sql.Int, orderId);
      updateRequest.input('NewStatus', sql.VarChar(20), newStatus);
      
      if (newStatus === 'Delivered') {
        updateRequest.input('DeliveredAt', sql.DateTime2, new Date());
        await updateRequest.query(`
          UPDATE Orders 
          SET OrderStatus = @NewStatus, DeliveredAt = @DeliveredAt, UpdatedAt = GETDATE()
          WHERE OrderID = @OrderID
        `);
      } else {
        await updateRequest.query(`
          UPDATE Orders 
          SET OrderStatus = @NewStatus, UpdatedAt = GETDATE()
          WHERE OrderID = @OrderID
        `);
      }
      
      const historyRequest = new sql.Request(transaction);
      historyRequest.input('OrderID', sql.Int, orderId);
      historyRequest.input('OldStatus', sql.VarChar(20), oldStatus);
      historyRequest.input('NewStatus', sql.VarChar(20), newStatus);
      historyRequest.input('Notes', sql.NVarChar(500), notes);
      historyRequest.input('ChangedBy', sql.Int, changedBy);
      
      await historyRequest.query(`
        INSERT INTO OrderStatusHistory (OrderID, OldStatus, NewStatus, Notes, ChangedBy)
        VALUES (@OrderID, @OldStatus, @NewStatus, @Notes, @ChangedBy)
      `);
      
      await transaction.commit();
      return { success: true, oldStatus, newStatus };
      
    } catch (error) {
      await transaction.rollback();
      logger.error('Error updating order status:', error);
      throw error;
    }
  }

  static async getOrderStats(userId) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT 
            COUNT(*) as TotalOrders,
            SUM(FinalAmount) as TotalSpent,
            AVG(FinalAmount) as AverageOrderValue,
            COUNT(CASE WHEN OrderStatus = 'Delivered' THEN 1 END) as DeliveredOrders,
            COUNT(CASE WHEN OrderStatus = 'Pending' THEN 1 END) as PendingOrders
          FROM Orders 
          WHERE UserID = @UserID
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error getting order stats:', error);
      throw error;
    }
  }
}

module.exports = Order;