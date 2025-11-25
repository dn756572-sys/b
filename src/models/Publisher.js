const sql = require('../config/database/sqlserver.config');

class Publisher {
  static async create(publisherData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('PublisherName', sql.NVarChar(255), publisherData.PublisherName)
      .input('ContactPerson', sql.NVarChar(255), publisherData.ContactPerson)
      .input('Email', sql.VarChar(255), publisherData.Email)
      .input('Phone', sql.VarChar(20), publisherData.Phone)
      .input('Address', sql.NVarChar(500), publisherData.Address)
      .input('Website', sql.VarChar(255), publisherData.Website)
      .query(`
        INSERT INTO Publishers (PublisherName, ContactPerson, Email, Phone, Address, Website)
        OUTPUT INSERTED.*
        VALUES (@PublisherName, @ContactPerson, @Email, @Phone, @Address, @Website)
      `);
    
    return result.recordset[0];
  }

  static async findById(publisherId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('PublisherID', sql.Int, publisherId)
      .query(`
        SELECT p.*,
               (SELECT COUNT(*) FROM Books b WHERE b.PublisherID = p.PublisherID AND b.IsActive = 1) as BookCount
        FROM Publishers p
        WHERE p.PublisherID = @PublisherID AND p.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async findAll() {
    const pool = await sql;
    
    const result = await pool.request().query(`
      SELECT 
        p.*,
        (SELECT COUNT(*) FROM Books b WHERE b.PublisherID = p.PublisherID AND b.IsActive = 1) as BookCount
      FROM Publishers p
      WHERE p.IsActive = 1
      ORDER BY p.PublisherName
    `);
    
    return result.recordset;
  }

  static async getBooksByPublisher(publisherId, page = 1, limit = 12) {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    const result = await pool.request()
      .input('PublisherID', sql.Int, publisherId)
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT 
          b.BookID,
          b.Title,
          b.ISBN13,
          b.CoverImageURL,
          b.PublicationYear,
          (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating,
          (SELECT MIN(bv.Price) FROM BookVariants bv WHERE bv.BookID = b.BookID AND bv.IsAvailable = 1) as MinPrice
        FROM Books b
        WHERE b.PublisherID = @PublisherID 
          AND b.IsActive = 1
        ORDER BY b.PublicationYear DESC, b.Title
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }

  static async updateBookCount(publisherId) {
    const pool = await sql;
    
    await pool.request()
      .input('PublisherID', sql.Int, publisherId)
      .query(`
        UPDATE Publishers 
        SET BookCount = (
          SELECT COUNT(*) FROM Books b 
          WHERE b.PublisherID = @PublisherID AND b.IsActive = 1
        ),
        UpdatedAt = GETDATE()
        WHERE PublisherID = @PublisherID
      `);
    
    return true;
  }
}

module.exports = Publisher;