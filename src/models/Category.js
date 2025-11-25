const sql = require('../config/database/sqlserver.config');

class Category {
  static async findAll() {
    const pool = await sql;
    const result = await pool.request().query(`
      SELECT c.*, 
             (SELECT COUNT(*) FROM BookCategories bc WHERE bc.CategoryID = c.CategoryID) as BookCount
      FROM Categories c
      WHERE c.IsActive = 1
      ORDER BY c.DisplayOrder, c.CategoryName
    `);
    
    return result.recordset;
  }

  static async findById(categoryId) {
    const pool = await sql;
    const result = await pool.request()
      .input('CategoryID', sql.Int, categoryId)
      .query(`
        SELECT c.*, 
               (SELECT COUNT(*) FROM BookCategories bc WHERE bc.CategoryID = c.CategoryID) as BookCount
        FROM Categories c
        WHERE c.CategoryID = @CategoryID AND c.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async findWithSubcategories() {
    const pool = await sql;
    const result = await pool.request().query(`
      WITH CategoryTree AS (
        SELECT 
          c.CategoryID,
          c.CategoryName,
          c.ParentCategoryID,
          c.Description,
          c.ImageURL,
          c.DisplayOrder,
          0 as Level
        FROM Categories c
        WHERE c.ParentCategoryID IS NULL AND c.IsActive = 1
        
        UNION ALL
        
        SELECT 
          c.CategoryID,
          c.CategoryName,
          c.ParentCategoryID,
          c.Description,
          c.ImageURL,
          c.DisplayOrder,
          ct.Level + 1
        FROM Categories c
        INNER JOIN CategoryTree ct ON c.ParentCategoryID = ct.CategoryID
        WHERE c.IsActive = 1
      )
      SELECT 
        ct.*,
        (SELECT COUNT(*) FROM BookCategories bc WHERE bc.CategoryID = ct.CategoryID) as BookCount
      FROM CategoryTree ct
      ORDER BY ct.Level, ct.DisplayOrder, ct.CategoryName
    `);
    
    return result.recordset;
  }

  static async getBooksByCategory(categoryId, page = 1, limit = 12) {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    const result = await pool.request()
      .input('CategoryID', sql.Int, categoryId)
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT 
          b.BookID, b.Title, b.Author, b.ISBN, b.CoverImageURL,
          MIN(bv.Price) as MinPrice,
          (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating
        FROM Books b
        INNER JOIN BookCategories bc ON b.BookID = bc.BookID
        INNER JOIN BookVariants bv ON b.BookID = bv.BookID
        WHERE bc.CategoryID = @CategoryID 
          AND b.IsActive = 1 
          AND bv.IsAvailable = 1
        GROUP BY b.BookID, b.Title, b.Author, b.ISBN, b.CoverImageURL
        ORDER BY b.Title
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }
}

module.exports = Category;