const sql = require('../config/database/sqlserver.config');

class Review {
  static async create(reviewData) {
    const pool = await sql;
    
    // Check if user already reviewed this book
    const existingReview = await pool.request()
      .input('BookID', sql.Int, reviewData.BookID)
      .input('UserID', sql.Int, reviewData.UserID)
      .query(`
        SELECT ReviewID FROM Reviews 
        WHERE BookID = @BookID AND UserID = @UserID
      `);
    
    if (existingReview.recordset.length > 0) {
      throw new Error('You have already reviewed this book');
    }
    
    // Verify purchase
    const purchase = await pool.request()
      .input('UserID', sql.Int, reviewData.UserID)
      .input('BookID', sql.Int, reviewData.BookID)
      .query(`
        SELECT TOP 1 oi.OrderItemID
        FROM OrderItems oi
        INNER JOIN Orders o ON oi.OrderID = o.OrderID
        INNER JOIN BookVariants bv ON oi.VariantID = bv.VariantID
        WHERE o.UserID = @UserID 
          AND bv.BookID = @BookID
          AND o.OrderStatus = 'Delivered'
      `);
    
    const isVerifiedPurchase = purchase.recordset.length > 0;
    
    const result = await pool.request()
      .input('BookID', sql.Int, reviewData.BookID)
      .input('UserID', sql.Int, reviewData.UserID)
      .input('OrderID', sql.Int, reviewData.OrderID)
      .input('Rating', sql.Int, reviewData.Rating)
      .input('Title', sql.NVarChar(255), reviewData.Title)
      .input('Comment', sql.NVarChar(2000), reviewData.Comment)
      .input('IsVerifiedPurchase', sql.Bit, isVerifiedPurchase)
      .query(`
        INSERT INTO Reviews (BookID, UserID, OrderID, Rating, Title, Comment, IsVerifiedPurchase)
        OUTPUT INSERTED.*
        VALUES (@BookID, @UserID, @OrderID, @Rating, @Title, @Comment, @IsVerifiedPurchase)
      `);
    
    // Update book rating stats
    await this.updateBookRating(reviewData.BookID);
    
    return result.recordset[0];
  }

  static async findByBookId(bookId, page = 1, limit = 10, sort = 'helpful') {
    const pool = await sql;
    const offset = (page - 1) * limit;
    
    let orderBy = 'r.HelpfulCount DESC, r.CreatedAt DESC';
    switch (sort) {
      case 'recent':
        orderBy = 'r.CreatedAt DESC';
        break;
      case 'rating_high':
        orderBy = 'r.Rating DESC, r.CreatedAt DESC';
        break;
      case 'rating_low':
        orderBy = 'r.Rating ASC, r.CreatedAt DESC';
        break;
    }
    
    const result = await pool.request()
      .input('BookID', sql.Int, bookId)
      .input('Offset', sql.Int, offset)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT 
          r.*,
          u.FirstName,
          u.LastName,
          u.AvatarURL,
          (SELECT COUNT(*) FROM ReviewHelpful rh WHERE rh.ReviewID = r.ReviewID AND rh.IsHelpful = 1) as HelpfulCount,
          (SELECT COUNT(*) FROM ReviewHelpful rh WHERE rh.ReviewID = r.ReviewID AND rh.IsHelpful = 0) as NotHelpfulCount
        FROM Reviews r
        INNER JOIN Users u ON r.UserID = u.UserID
        WHERE r.BookID = @BookID AND r.IsApproved = 1
        ORDER BY ${orderBy}
        OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
      `);
    
    return result.recordset;
  }

  static async getBookRatingStats(bookId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('BookID', sql.Int, bookId)
      .query(`
        SELECT 
          BookID,
          COUNT(*) as TotalReviews,
          AVG(CAST(Rating AS FLOAT)) as AverageRating,
          COUNT(CASE WHEN Rating = 1 THEN 1 END) as Rating1,
          COUNT(CASE WHEN Rating = 2 THEN 1 END) as Rating2,
          COUNT(CASE WHEN Rating = 3 THEN 1 END) as Rating3,
          COUNT(CASE WHEN Rating = 4 THEN 1 END) as Rating4,
          COUNT(CASE WHEN Rating = 5 THEN 1 END) as Rating5
        FROM Reviews
        WHERE BookID = @BookID AND IsApproved = 1
        GROUP BY BookID
      `);
    
    if (result.recordset.length === 0) {
      return {
        BookID: bookId,
        TotalReviews: 0,
        AverageRating: 0,
        Rating1: 0,
        Rating2: 0,
        Rating3: 0,
        Rating4: 0,
        Rating5: 0
      };
    }
    
    const stats = result.recordset[0];
    stats.AverageRating = Math.round(stats.AverageRating * 100) / 100;
    
    return stats;
  }

  static async updateBookRating(bookId) {
    const pool = await sql;
    const stats = await this.getBookRatingStats(bookId);
    
    await pool.request()
      .input('BookID', sql.Int, bookId)
      .input('AverageRating', sql.Decimal(3,2), stats.AverageRating)
      .input('ReviewCount', sql.Int, stats.TotalReviews)
      .query(`
        UPDATE Books 
        SET 
          AverageRating = @AverageRating,
          ReviewCount = @ReviewCount,
          UpdatedAt = GETDATE()
        WHERE BookID = @BookID
      `);
    
    return stats;
  }

  static async markHelpful(reviewId, userId) {
    const pool = await sql;
    
    // Check if already voted
    const existingVote = await pool.request()
      .input('ReviewID', sql.Int, reviewId)
      .input('UserID', sql.Int, userId)
      .query(`
        SELECT HelpfulID FROM ReviewHelpful 
        WHERE ReviewID = @ReviewID AND UserID = @UserID
      `);
    
    if (existingVote.recordset.length > 0) {
      throw new Error('You have already voted for this review');
    }
    
    await pool.request()
      .input('ReviewID', sql.Int, reviewId)
      .input('UserID', sql.Int, userId)
      .input('IsHelpful', sql.Bit, 1)
      .query(`
        INSERT INTO ReviewHelpful (ReviewID, UserID, IsHelpful)
        VALUES (@ReviewID, @UserID, @IsHelpful)
      `);
    
    return true;
  }

  static async approveReview(reviewId, adminId) {
    const pool = await sql;
    
    await pool.request()
      .input('ReviewID', sql.Int, reviewId)
      .input('ApprovedBy', sql.Int, adminId)
      .query(`
        UPDATE Reviews 
        SET IsApproved = 1, ApprovedBy = @ApprovedBy, ApprovedAt = GETDATE()
        WHERE ReviewID = @ReviewID
      `);
    
    return true;
  }
}

module.exports = Review;