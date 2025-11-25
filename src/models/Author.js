const sql = require('../config/database/sqlserver.config');

class Author {
  static async create(authorData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('FirstName', sql.NVarChar(100), authorData.FirstName)
      .input('LastName', sql.NVarChar(100), authorData.LastName)
      .input('Bio', sql.NVarChar(1000), authorData.Bio)
      .input('Email', sql.VarChar(255), authorData.Email)
      .input('PhotoURL', sql.VarChar(500), authorData.PhotoURL)
      .query(`
        INSERT INTO Authors (FirstName, LastName, Bio, Email, PhotoURL)
        OUTPUT INSERTED.*
        VALUES (@FirstName, @LastName, @Bio, @Email, @PhotoURL)
      `);
    
    return result.recordset[0];
  }

  static async findById(authorId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('AuthorID', sql.Int, authorId)
      .query(`
        SELECT a.*,
               (SELECT COUNT(*) FROM BookAuthors ba WHERE ba.AuthorID = a.AuthorID) as BookCount
        FROM Authors a
        WHERE a.AuthorID = @AuthorID AND a.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async findAll(page = 1, limit = 20) {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    const result = await pool.request()
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT 
          a.*,
          (SELECT COUNT(*) FROM BookAuthors ba WHERE ba.AuthorID = a.AuthorID) as BookCount
        FROM Authors a
        WHERE a.IsActive = 1
        ORDER BY a.LastName, a.FirstName
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }

  static async getBooksByAuthor(authorId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('AuthorID', sql.Int, authorId)
      .query(`
        SELECT 
          b.BookID,
          b.Title,
          b.ISBN13,
          b.CoverImageURL,
          b.PublicationYear,
          p.PublisherName,
          (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating
        FROM Books b
        INNER JOIN BookAuthors ba ON b.BookID = ba.BookID
        INNER JOIN Publishers p ON b.PublisherID = p.PublisherID
        WHERE ba.AuthorID = @AuthorID 
          AND b.IsActive = 1
        ORDER BY b.PublicationYear DESC, b.Title
      `);
    
    return result.recordset;
  }

  static async updateBookCount(authorId) {
    const pool = await sql;
    
    await pool.request()
      .input('AuthorID', sql.Int, authorId)
      .query(`
        UPDATE Authors 
        SET BookCount = (
          SELECT COUNT(*) FROM BookAuthors ba 
          WHERE ba.AuthorID = @AuthorID
        ),
        UpdatedAt = GETDATE()
        WHERE AuthorID = @AuthorID
      `);
    
    return true;
  }
}

module.exports = Author;