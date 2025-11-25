const sql = require('../../config/database/sqlserver.config');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

class PaymentService {
  static async createPaymentIntent(orderId, paymentMethod) {
    const pool = await sql;
    
    // Get order details
    const orderResult = await pool.request()
      .input('OrderID', sql.Int, orderId)
      .query(`
        SELECT 
          o.OrderID,
          o.OrderNumber,
          o.FinalAmount,
          o.Currency,
          u.Email,
          u.FirstName,
          u.LastName
        FROM Orders o
        INNER JOIN Users u ON o.UserID = u.UserID
        WHERE o.OrderID = @OrderID
      `);
    
    if (orderResult.recordset.length === 0) {
      throw new Error('Order not found');
    }
    
    const order = orderResult.recordset[0];
    
    try {
      // Create Stripe payment intent
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(order.FinalAmount * 100), // Convert to cents
        currency: order.Currency || 'usd',
        payment_method_types: [paymentMethod],
        metadata: {
          order_id: order.OrderID,
          order_number: order.OrderNumber
        },
        receipt_email: order.Email,
        description: `Payment for order #${order.OrderNumber}`
      });
      
      // Record payment in database
      await pool.request()
        .input('OrderID', sql.Int, orderId)
        .input('PaymentGateway', sql.VarChar(50), 'Stripe')
        .input('TransactionID', sql.VarChar(100), paymentIntent.id)
        .input('PaymentMethod', sql.VarChar(50), paymentMethod)
        .input('Amount', sql.Decimal(12,2), order.FinalAmount)
        .input('Currency', sql.VarChar(3), order.Currency || 'USD')
        .input('PaymentStatus', sql.VarChar(20), 'Pending')
        .query(`
          INSERT INTO Payments (OrderID, PaymentGateway, TransactionID, PaymentMethod, Amount, Currency, PaymentStatus)
          VALUES (@OrderID, @PaymentGateway, @TransactionID, @PaymentMethod, @Amount, @Currency, @PaymentStatus)
        `);
      
      return {
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        amount: order.FinalAmount,
        currency: order.Currency
      };
      
    } catch (error) {
      console.error('Payment intent creation failed:', error);
      throw new Error('Payment processing failed');
    }
  }

  static async handlePaymentSuccess(paymentIntentId) {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // Verify payment with Stripe
      const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
      
      if (paymentIntent.status !== 'succeeded') {
        throw new Error('Payment not successful');
      }
      
      // Update payment status
      const updatePaymentRequest = new sql.Request(transaction);
      updatePaymentRequest.input('TransactionID', sql.VarChar(100), paymentIntentId);
      updatePaymentRequest.input('PaidAt', sql.DateTime2, new Date());
      
      await updatePaymentRequest.query(`
        UPDATE Payments 
        SET PaymentStatus = 'Completed',
            PaidAt = @PaidAt,
            UpdatedAt = GETDATE()
        WHERE TransactionID = @TransactionID
      `);
      
      // Update order status
      const updateOrderRequest = new sql.Request(transaction);
      updateOrderRequest.input('TransactionID', sql.VarChar(100), paymentIntentId);
      
      const orderResult = await updateOrderRequest.query(`
        SELECT OrderID FROM Payments WHERE TransactionID = @TransactionID
      `);
      
      if (orderResult.recordset.length > 0) {
        const orderId = orderResult.recordset[0].OrderID;
        
        await this.updateOrderStatus(transaction, orderId, 'Confirmed', 'Payment completed successfully');
      }
      
      await transaction.commit();
      return true;
      
    } catch (error) {
      await transaction.rollback();
      console.error('Payment success handling failed:', error);
      throw error;
    }
  }

  static async updateOrderStatus(transaction, orderId, newStatus, notes = '') {
    const request = new sql.Request(transaction);
    request.input('OrderID', sql.Int, orderId);
    request.input('NewStatus', sql.VarChar(20), newStatus);
    
    // Update order status
    await request.query(`
      UPDATE Orders 
      SET OrderStatus = @NewStatus,
          PaymentStatus = 'Paid',
          UpdatedAt = GETDATE()
      WHERE OrderID = @OrderID
    `);
    
    // Add status history
    const historyRequest = new sql.Request(transaction);
    historyRequest.input('OrderID', sql.Int, orderId);
    historyRequest.input('OldStatus', sql.VarChar(20), 'Pending');
    historyRequest.input('NewStatus', sql.VarChar(20), newStatus);
    historyRequest.input('Notes', sql.NVarChar(500), notes);
    historyRequest.input('ChangedBy', sql.Int, 1); // System user
    
    await historyRequest.query(`
      INSERT INTO OrderStatusHistory (OrderID, OldStatus, NewStatus, Notes, ChangedBy)
      VALUES (@OrderID, @OldStatus, @NewStatus, @Notes, @ChangedBy)
    `);
  }

  static async processRefund(orderId, refundAmount, reason = '') {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // Get payment details
      const paymentResult = await pool.request()
        .input('OrderID', sql.Int, orderId)
        .query('SELECT * FROM Payments WHERE OrderID = @OrderID AND PaymentStatus = "Completed"');
      
      if (paymentResult.recordset.length === 0) {
        throw new Error('No completed payment found for this order');
      }
      
      const payment = paymentResult.recordset[0];
      
      // Process refund with Stripe
      const refund = await stripe.refunds.create({
        payment_intent: payment.TransactionID,
        amount: Math.round(refundAmount * 100),
        metadata: {
          order_id: orderId,
          reason: reason
        }
      });
      
      // Update payment status
      const updatePaymentRequest = new sql.Request(transaction);
      updatePaymentRequest.input('PaymentID', sql.Int, payment.PaymentID);
      updatePaymentRequest.input('RefundedAt', sql.DateTime2, new Date());
      
      await updatePaymentRequest.query(`
        UPDATE Payments 
        SET PaymentStatus = 'Refunded',
            RefundedAt = @RefundedAt,
            UpdatedAt = GETDATE()
        WHERE PaymentID = @PaymentID
      `);
      
      // Update order status
      await this.updateOrderStatus(transaction, orderId, 'Refunded', `Refund processed: ${reason}`);
      
      await transaction.commit();
      return refund;
      
    } catch (error) {
      await transaction.rollback();
      console.error('Refund processing failed:', error);
      throw error;
    }
  }
}

module.exports = PaymentService;