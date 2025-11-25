const sql = require('../config/database/sqlserver.config');

class Notification {
  static async create(notificationData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('UserID', sql.Int, notificationData.UserID)
      .input('NotificationType', sql.VarChar(50), notificationData.NotificationType)
      .input('Title', sql.NVarChar(255), notificationData.Title)
      .input('Message', sql.NVarChar(1000), notificationData.Message)
      .input('RelatedEntityType', sql.VarChar(50), notificationData.RelatedEntityType)
      .input('RelatedEntityID', sql.Int, notificationData.RelatedEntityID)
      .input('ActionURL', sql.VarChar(500), notificationData.ActionURL)
      .query(`
        INSERT INTO Notifications (UserID, NotificationType, Title, Message, RelatedEntityType, RelatedEntityID, ActionURL)
        OUTPUT INSERTED.*
        VALUES (@UserID, @NotificationType, @Title, @Message, @RelatedEntityType, @RelatedEntityID, @ActionURL)
      `);
    
    return result.recordset[0];
  }

  static async findByUserId(userId, page = 1, limit = 20, unreadOnly = false) {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    let whereClause = 'WHERE n.UserID = @UserID';
    if (unreadOnly) {
      whereClause += ' AND n.IsRead = 0';
    }
    
    const result = await pool.request()
      .input('UserID', sql.Int, userId)
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT n.*
        FROM Notifications n
        ${whereClause}
        ORDER BY n.SentAt DESC
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }

  static async markAsRead(notificationId) {
    const pool = await sql;
    
    await pool.request()
      .input('NotificationID', sql.Int, notificationId)
      .query(`
        UPDATE Notifications 
        SET IsRead = 1, ReadAt = GETDATE()
        WHERE NotificationID = @NotificationID
      `);
    
    return true;
  }

  static async markAllAsRead(userId) {
    const pool = await sql;
    
    await pool.request()
      .input('UserID', sql.Int, userId)
      .query(`
        UPDATE Notifications 
        SET IsRead = 1, ReadAt = GETDATE()
        WHERE UserID = @UserID AND IsRead = 0
      `);
    
    return true;
  }

  static async getUnreadCount(userId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('UserID', sql.Int, userId)
      .query(`
        SELECT COUNT(*) as UnreadCount
        FROM Notifications
        WHERE UserID = @UserID AND IsRead = 0
      `);
    
    return result.recordset[0].UnreadCount;
  }

  static async createLowStockNotification(variantId) {
    const pool = await sql;
    
    // Get variant details
    const variantResult = await pool.request()
      .input('VariantID', sql.Int, variantId)
      .query(`
        SELECT 
          bv.*,
          b.Title,
          b.BookID
        FROM BookVariants bv
        INNER JOIN Books b ON bv.BookID = b.BookID
        WHERE bv.VariantID = @VariantID
      `);
    
    if (variantResult.recordset.length === 0) return;
    
    const variant = variantResult.recordset[0];
    
    // Get admin users to notify
    const adminsResult = await pool.request().query(`
      SELECT UserID FROM Users WHERE UserType = 'Admin' AND IsActive = 1
    `);
    
    const notifications = [];
    for (const admin of adminsResult.recordset) {
      const notification = await this.create({
        UserID: admin.UserID,
        NotificationType: 'InventoryAlert',
        Title: 'Low Stock Alert',
        Message: `Book "${variant.Title}" is running low on stock. Current quantity: ${variant.StockQuantity}`,
        RelatedEntityType: 'Book',
        RelatedEntityID: variant.BookID,
        ActionURL: `/admin/inventory/${variant.BookID}`
      });
      notifications.push(notification);
    }
    
    return notifications;
  }

  static async createOrderStatusNotification(orderId, newStatus) {
    const pool = await sql;
    
    // Get order details
    const orderResult = await pool.request()
      .input('OrderID', sql.Int, orderId)
      .query(`
        SELECT 
          o.*,
          u.UserID,
          u.FirstName,
          u.LastName
        FROM Orders o
        INNER JOIN Users u ON o.UserID = u.UserID
        WHERE o.OrderID = @OrderID
      `);
    
    if (orderResult.recordset.length === 0) return;
    
    const order = orderResult.recordset[0];
    
    let title, message;
    switch (newStatus) {
      case 'Confirmed':
        title = 'Order Confirmed';
        message = `Your order #${order.OrderNumber} has been confirmed and is being processed.`;
        break;
      case 'Shipped':
        title = 'Order Shipped';
        message = `Your order #${order.OrderNumber} has been shipped. Track your delivery for updates.`;
        break;
      case 'Delivered':
        title = 'Order Delivered';
        message = `Your order #${order.OrderNumber} has been delivered. Thank you for your purchase!`;
        break;
      default:
        return;
    }
    
    const notification = await this.create({
      UserID: order.UserID,
      NotificationType: 'OrderUpdate',
      Title: title,
      Message: message,
      RelatedEntityType: 'Order',
      RelatedEntityID: orderId,
      ActionURL: `/orders/${orderId}`
    });
    
    return notification;
  }
}

module.exports = Notification;