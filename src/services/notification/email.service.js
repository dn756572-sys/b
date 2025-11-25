const sql = require('../../config/database/sqlserver.config');
const nodemailer = require('nodemailer');

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransporter({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  static async getEmailTemplate(templateName) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('TemplateName', sql.VarChar(100), templateName)
      .query('SELECT * FROM EmailTemplates WHERE TemplateName = @TemplateName AND IsActive = 1');
    
    return result.recordset[0];
  }

  async sendOrderConfirmation(orderId) {
    const pool = await sql;
    
    // Get order details
    const orderResult = await pool.request()
      .input('OrderID', sql.Int, orderId)
      .query(`
        SELECT 
          o.*,
          u.FirstName,
          u.LastName,
          u.Email,
          a.FullName as ShippingName,
          a.AddressLine1,
          a.City,
          a.State,
          a.Country,
          a.PostalCode
        FROM Orders o
        INNER JOIN Users u ON o.UserID = u.UserID
        LEFT JOIN Addresses a ON o.ShippingAddressID = a.AddressID
        WHERE o.OrderID = @OrderID
      `);
    
    if (orderResult.recordset.length === 0) return;
    
    const order = orderResult.recordset[0];
    
    // Get order items
    const itemsResult = await pool.request()
      .input('OrderID', sql.Int, orderId)
      .query(`
        SELECT 
          oi.*,
          b.Title,
          b.ISBN13,
          bv.VariantType,
          bv.Condition
        FROM OrderItems oi
        INNER JOIN BookVariants bv ON oi.VariantID = bv.VariantID
        INNER JOIN Books b ON bv.BookID = b.BookID
        WHERE oi.OrderID = @OrderID
      `);
    
    const template = await EmailService.getEmailTemplate('OrderConfirmation');
    if (!template) return;
    
    const emailContent = this.replaceTemplateVariables(template.BodyTemplate, {
      customerName: `${order.FirstName} ${order.LastName}`,
      orderNumber: order.OrderNumber,
      orderDate: order.OrderDate.toLocaleDateString(),
      orderTotal: order.FinalAmount.toFixed(2),
      shippingAddress: `${order.ShippingName}, ${order.AddressLine1}, ${order.City}, ${order.State} ${order.PostalCode}, ${order.Country}`,
      items: itemsResult.recordset.map(item => `
        <tr>
          <td>${item.Title}</td>
          <td>${item.VariantType} ${item.Condition ? `(${item.Condition})` : ''}</td>
          <td>${item.Quantity}</td>
          <td>$${item.UnitPrice.toFixed(2)}</td>
          <td>$${item.TotalPrice.toFixed(2)}</td>
        </tr>
      `).join('')
    });
    
    await this.sendEmail({
      to: order.Email,
      subject: template.Subject.replace('{{orderNumber}}', order.OrderNumber),
      html: emailContent
    });
    
    return true;
  }

  async sendLowStockAlert(variantId) {
    const pool = await sql;
    
    // Get variant details
    const variantResult = await pool.request()
      .input('VariantID', sql.Int, variantId)
      .query(`
        SELECT 
          bv.*,
          b.Title,
          b.ISBN13
        FROM BookVariants bv
        INNER JOIN Books b ON bv.BookID = b.BookID
        WHERE bv.VariantID = @VariantID
      `);
    
    if (variantResult.recordset.length === 0) return;
    
    const variant = variantResult.recordset[0];
    
    // Get admin emails
    const adminsResult = await pool.request().query(`
      SELECT Email FROM Users WHERE UserType = 'Admin' AND IsActive = 1
    `);
    
    const template = await EmailService.getEmailTemplate('LowStockAlert');
    if (!template) return;
    
    const emailContent = this.replaceTemplateVariables(template.BodyTemplate, {
      bookTitle: variant.Title,
      isbn: variant.ISBN13,
      variantType: variant.VariantType,
      currentStock: variant.StockQuantity,
      reorderLevel: variant.ReorderLevel
    });
    
    const adminEmails = adminsResult.recordset.map(admin => admin.Email);
    
    for (const email of adminEmails) {
      await this.sendEmail({
        to: email,
        subject: template.Subject.replace('{{bookTitle}}', variant.Title),
        html: emailContent
      });
    }
    
    return true;
  }

  async sendEmail(mailOptions) {
    try {
      const defaultOptions = {
        from: process.env.SMTP_FROM || 'noreply@universitybookstore.com',
        ...mailOptions
      };
      
      await this.transporter.sendMail(defaultOptions);
      console.log(`Email sent to: ${mailOptions.to}`);
      return true;
    } catch (error) {
      console.error('Email sending failed:', error);
      return false;
    }
  }

  replaceTemplateVariables(template, variables) {
    let content = template;
    Object.keys(variables).forEach(key => {
      const placeholder = `{{${key}}}`;
      content = content.split(placeholder).join(variables[key]);
    });
    return content;
  }
}

module.exports = EmailService;