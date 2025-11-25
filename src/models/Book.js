const { dbUtils, sql, getPool } = require('../config/database/sqlserver.config');
const logger = require('../utils/logger/app-logger');

class Book {
  static async create(bookData) {
    try {
      const pool = await getPool();
      const request = pool.request();
      
      request.input('ISBN13', sql.VarChar(13), bookData.ISBN13);
      request.input('ISBN10', sql.VarChar(10), bookData.ISBN10 || null);
      request.input('Title', sql.NVarChar(500), bookData.Title);
      request.input('Subtitle', sql.NVarChar(500), bookData.Subtitle || null);
      request.input('Edition', sql.Int, bookData.Edition || 1);
      request.input('PublicationYear', sql.Int, bookData.PublicationYear);
      request.input('PublisherID', sql.Int, bookData.PublisherID);
      request.input('Language', sql.VarChar(50), bookData.Language || 'English');
      request.input('PageCount', sql.Int, bookData.PageCount || null);
      request.input('Description', sql.NVarChar(sql.MAX), bookData.Description || null);
      request.input('CoverImageURL', sql.VarChar(500), bookData.CoverImageURL || null);
      request.input('SamplePDFURL', sql.VarChar(500), bookData.SamplePDFURL || null);
      request.input('Weight', sql.Decimal(8,2), bookData.Weight || null);
      request.input('Dimensions', sql.VarChar(100), bookData.Dimensions || null);
      request.input('BookType', sql.VarChar(20), bookData.BookType || 'Textbook');
      request.input('AcademicLevel', sql.VarChar(20), bookData.AcademicLevel || null);
      request.input('IsRecommended', sql.Bit, bookData.IsRecommended || 0);
      request.input('IsFeatured', sql.Bit, bookData.IsFeatured || 0);
      
      const result = await request.query(`
        INSERT INTO Books (
          ISBN13, ISBN10, Title, Subtitle, Edition, PublicationYear, PublisherID,
          Language, PageCount, Description, CoverImageURL, SamplePDFURL, Weight,
          Dimensions, BookType, AcademicLevel, IsRecommended, IsFeatured
        ) 
        OUTPUT INSERTED.*
        VALUES (
          @ISBN13, @ISBN10, @Title, @Subtitle, @Edition, @PublicationYear, @PublisherID,
          @Language, @PageCount, @Description, @CoverImageURL, @SamplePDFURL, @Weight,
          @Dimensions, @BookType, @AcademicLevel, @IsRecommended, @IsFeatured
        )
      `);
      
      const book = result.recordset[0];
      logger.info(`Book created successfully: ${book.Title} (ID: ${book.BookID})`);
      
      return book;
    } catch (error) {
      logger.error('Error creating book:', error);
      throw error;
    }
  }

  static async findById(bookId) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('BookID', sql.Int, bookId)
        .query(`
          SELECT 
            b.*,
            p.PublisherName,
            (SELECT COUNT(*) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as ReviewCount,
            (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating,
            (SELECT STRING_AGG(CONCAT(a.FirstName, ' ', a.LastName), ', ') 
             FROM BookAuthors ba 
             INNER JOIN Authors a ON ba.AuthorID = a.AuthorID 
             WHERE ba.BookID = b.BookID) as AuthorNames
          FROM Books b
          LEFT JOIN Publishers p ON b.PublisherID = p.PublisherID
          WHERE b.BookID = @BookID AND b.IsActive = 1
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error finding book by ID:', error);
      throw error;
    }
  }

  static async findByISBN(isbn) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('ISBN', sql.VarChar(13), isbn)
        .query(`
          SELECT b.*, p.PublisherName
          FROM Books b
          LEFT JOIN Publishers p ON b.PublisherID = p.PublisherID
          WHERE (b.ISBN13 = @ISBN OR b.ISBN10 = @ISBN) AND b.IsActive = 1
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error finding book by ISBN:', error);
      throw error;
    }
  }

  static async searchBooks(searchTerm, filters = {}, page = 1, limit = 12) {
    try {
      const pool = await getPool();
      const { offset } = dbUtils.mapPagination(page, limit);
      
      let query = `
        SELECT 
          b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear,
          p.PublisherName,
          (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating,
          (SELECT COUNT(*) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as ReviewCount,
          MIN(bv.Price) as MinPrice,
          MAX(bv.StockQuantity) as MaxStock
        FROM Books b
        LEFT JOIN Publishers p ON b.PublisherID = p.PublisherID
        LEFT JOIN BookVariants bv ON b.BookID = bv.BookID AND bv.IsAvailable = 1
        WHERE b.IsActive = 1
      `;
      
      const request = pool.request();
      request.input('Offset', sql.Int, offset);
      request.input('Limit', sql.Int, limit);
      
      if (searchTerm) {
        query += ` AND (b.Title LIKE '%' + @SearchTerm + '%' OR b.Description LIKE '%' + @SearchTerm + '%')`;
        request.input('SearchTerm', sql.NVarChar(255), searchTerm);
      }
      
      if (filters.categoryId) {
        query += ` AND EXISTS (
          SELECT 1 FROM BookCategories bc 
          WHERE bc.BookID = b.BookID AND bc.CategoryID = @CategoryID
        )`;
        request.input('CategoryID', sql.Int, filters.categoryId);
      }
      
      if (filters.publisherId) {
        query += ` AND b.PublisherID = @PublisherID`;
        request.input('PublisherID', sql.Int, filters.publisherId);
      }
      
      if (filters.minPrice && filters.maxPrice) {
        query += ` AND EXISTS (
          SELECT 1 FROM BookVariants bv2 
          WHERE bv2.BookID = b.BookID 
          AND bv2.Price BETWEEN @MinPrice AND @MaxPrice
          AND bv2.IsAvailable = 1
        )`;
        request.input('MinPrice', sql.Decimal(10,2), filters.minPrice);
        request.input('MaxPrice', sql.Decimal(10,2), filters.maxPrice);
      }
      
      if (filters.bookType) {
        query += ` AND b.BookType = @BookType`;
        request.input('BookType', sql.VarChar(20), filters.bookType);
      }
      
      query += ` 
        GROUP BY b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear, p.PublisherName
        ORDER BY b.Title
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `;
      
      const result = await request.query(query);
      return result.recordset;
    } catch (error) {
      logger.error('Error searching books:', error);
      throw error;
    }
  }

  static async getFeaturedBooks(limit = 8) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('Limit', sql.Int, limit)
        .query(`
          SELECT TOP (@Limit)
            b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear,
            p.PublisherName,
            (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating,
            MIN(bv.Price) as MinPrice
          FROM Books b
          LEFT JOIN Publishers p ON b.PublisherID = p.PublisherID
          LEFT JOIN BookVariants bv ON b.BookID = bv.BookID AND bv.IsAvailable = 1
          WHERE b.IsFeatured = 1 AND b.IsActive = 1
          GROUP BY b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear, p.PublisherName
          ORDER BY b.CreatedAt DESC
        `);
      
      return result.recordset;
    } catch (error) {
      logger.error('Error getting featured books:', error);
      throw error;
    }
  }

  static async updateInventory(bookId, quantityChange, changeType, userId) {
    try {
      const pool = await getPool();
      const transaction = new sql.Transaction(pool);
      
      await transaction.begin();
      
      // Get current variant
      const variantRequest = new sql.Request(transaction);
      variantRequest.input('BookID', sql.Int, bookId);
      const variantResult = await variantRequest.query(`
        SELECT TOP 1 VariantID, StockQuantity FROM BookVariants 
        WHERE BookID = @BookID AND IsAvailable = 1
      `);
      
      if (variantResult.recordset.length === 0) {
        throw new Error('No available variant found');
      }
      
      const variant = variantResult.recordset[0];
      const newQuantity = variant.StockQuantity + quantityChange;
      
      // Update variant stock
      const updateRequest = new sql.Request(transaction);
      updateRequest.input('VariantID', sql.Int, variant.VariantID);
      updateRequest.input('NewQuantity', sql.Int, newQuantity);
      await updateRequest.query(`
        UPDATE BookVariants 
        SET StockQuantity = @NewQuantity, 
            UpdatedAt = GETDATE()
        WHERE VariantID = @VariantID
      `);
      
      // Create inventory record
      const inventoryRequest = new sql.Request(transaction);
      inventoryRequest.input('VariantID', sql.Int, variant.VariantID);
      inventoryRequest.input('StockChange', sql.Int, quantityChange);
      inventoryRequest.input('StockType', sql.VarChar(20), changeType);
      inventoryRequest.input('StockBefore', sql.Int, variant.StockQuantity);
      inventoryRequest.input('StockAfter', sql.Int, newQuantity);
      inventoryRequest.input('CreatedBy', sql.Int, userId);
      
      await inventoryRequest.query(`
        INSERT INTO Inventory (VariantID, StockChange, StockType, StockBefore, StockAfter, CreatedBy)
        VALUES (@VariantID, @StockChange, @StockType, @StockBefore, @StockAfter, @CreatedBy)
      `);
      
      await transaction.commit();
      return { success: true, newQuantity };
      
    } catch (error) {
      await transaction.rollback();
      logger.error('Error updating book inventory:', error);
      throw error;
    }
  }

  static async getBooksByCategory(categoryId, page = 1, limit = 12) {
    try {
      const pool = await getPool();
      const { offset } = dbUtils.mapPagination(page, limit);
      
      const result = await pool.request()
        .input('CategoryID', sql.Int, categoryId)
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit)
        .query(`
          SELECT 
            b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear,
            p.PublisherName,
            (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.BookID = b.BookID AND r.IsApproved = 1) as AverageRating,
            MIN(bv.Price) as MinPrice
          FROM Books b
          INNER JOIN BookCategories bc ON b.BookID = bc.BookID
          LEFT JOIN Publishers p ON b.PublisherID = p.PublisherID
          LEFT JOIN BookVariants bv ON b.BookID = bv.BookID AND bv.IsAvailable = 1
          WHERE bc.CategoryID = @CategoryID AND b.IsActive = 1
          GROUP BY b.BookID, b.Title, b.ISBN13, b.CoverImageURL, b.PublicationYear, p.PublisherName
          ORDER BY b.Title
          OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
        `);
      
      return result.recordset;
    } catch (error) {
      logger.error('Error getting books by category:', error);
      throw error;
    }
  }
}

module.exports = Book;