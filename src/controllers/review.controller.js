const asyncHandler = require('../middleware/error/async-handler');
const Review = require('../models/Review');
const Book = require('../models/Book');
const responseHelper = require('../utils/helpers/response-helper');

// @desc    Get reviews for a book
// @route   GET /api/books/:bookId/reviews
// @access  Public
exports.getBookReviews = asyncHandler(async (req, res, next) => {
  const { bookId } = req.params;
  const { page = 1, limit = 10, sort = 'helpful' } = req.query;

  // Verify book exists
  const book = await Book.findById(bookId);
  if (!book) {
    return responseHelper.notFound(res, 'Book not found');
  }

  const reviews = await Review.getBookReviews(
    bookId, 
    parseInt(page), 
    parseInt(limit), 
    sort
  );

  const stats = await Review.getBookRatingStats(bookId);

  res.status(200).json({
    status: 'success',
    data: {
      reviews,
      stats,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(stats.totalReviews / limit),
        total: stats.totalReviews
      }
    }
  });
});

// @desc    Create a review
// @route   POST /api/books/:bookId/reviews
// @access  Private
exports.createReview = asyncHandler(async (req, res, next) => {
  const { bookId } = req.params;
  const { rating, title, comment, pros = [], cons = [] } = req.body;

  // Verify book exists
  const book = await Book.findById(bookId);
  if (!book) {
    return responseHelper.notFound(res, 'Book not found');
  }

  // Check if user already reviewed this book
  const existingReview = await Review.findOne({
    book: bookId,
    user: req.user.id
  });

  if (existingReview) {
    return responseHelper.badRequest(res, 'You have already reviewed this book');
  }

  // Create review
  const review = await Review.create({
    book: bookId,
    user: req.user.id,
    rating,
    title,
    comment,
    pros,
    cons
  });

  // Update book rating stats
  await Review.updateBookRating(bookId);

  await review.populate('user', 'firstName lastName universityId role');

  res.status(201).json({
    status: 'success',
    message: 'Review created successfully',
    data: {
      review
    }
  });
});

// @desc    Update a review
// @route   PUT /api/reviews/:id
// @access  Private
exports.updateReview = asyncHandler(async (req, res, next) => {
  const { rating, title, comment, pros, cons } = req.body;

  const review = await Review.findOne({
    _id: req.params.id,
    user: req.user.id
  });

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  // Update allowed fields
  const allowedUpdates = ['rating', 'title', 'comment', 'pros', 'cons'];
  allowedUpdates.forEach(field => {
    if (req.body[field] !== undefined) {
      review[field] = req.body[field];
    }
  });

  await review.save();
  await review.populate('user', 'firstName lastName universityId role');

  // Update book rating stats
  await Review.updateBookRating(review.book);

  res.status(200).json({
    status: 'success',
    message: 'Review updated successfully',
    data: {
      review
    }
  });
});

// @desc    Delete a review
// @route   DELETE /api/reviews/:id
// @access  Private
exports.deleteReview = asyncHandler(async (req, res, next) => {
  const review = await Review.findOne({
    _id: req.params.id,
    user: req.user.id
  });

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  const bookId = review.book;
  await Review.findByIdAndDelete(req.params.id);

  // Update book rating stats
  await Review.updateBookRating(bookId);

  res.status(200).json({
    status: 'success',
    message: 'Review deleted successfully'
  });
});

// @desc    Mark review as helpful
// @route   POST /api/reviews/:id/helpful
// @access  Private
exports.markHelpful = asyncHandler(async (req, res, next) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  await review.markHelpful(req.user.id);

  res.status(200).json({
    status: 'success',
    message: 'Review marked as helpful',
    data: {
      helpfulVotes: review.helpfulVotes
    }
  });
});

// @desc    Report a review
// @route   POST /api/reviews/:id/report
// @access  Private
exports.reportReview = asyncHandler(async (req, res, next) => {
  const { reason } = req.body;

  const review = await Review.findById(req.params.id);

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  await review.report(req.user.id, reason);

  res.status(200).json({
    status: 'success',
    message: 'Review reported successfully'
  });
});

// @desc    Get user's reviews
// @route   GET /api/users/reviews
// @access  Private
exports.getUserReviews = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 10 } = req.query;

  const skip = (page - 1) * limit;

  const [reviews, total] = await Promise.all([
    Review.find({ user: req.user.id })
      .populate('book', 'title coverImage isbn authors')
      .populate({
        path: 'book',
        populate: {
          path: 'authors',
          select: 'name'
        }
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments({ user: req.user.id })
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      reviews,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    }
  });
});

// @desc    Get pending reviews (Admin only)
// @route   GET /api/reviews/pending
// @access  Private/Admin
exports.getPendingReviews = asyncHandler(async (req, res, next) => {
  const { page = 1, limit = 20 } = req.query;

  const skip = (page - 1) * limit;

  const [reviews, total] = await Promise.all([
    Review.find({ isApproved: false })
      .populate('user', 'firstName lastName universityId role')
      .populate('book', 'title coverImage isbn')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments({ isApproved: false })
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      reviews,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    }
  });
});

// @desc    Approve review (Admin only)
// @route   PUT /api/reviews/:id/approve
// @access  Private/Admin
exports.approveReview = asyncHandler(async (req, res, next) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  await review.approve(req.user.id);

  // Update book rating stats
  await Review.updateBookRating(review.book);

  res.status(200).json({
    status: 'success',
    message: 'Review approved successfully',
    data: {
      review
    }
  });
});

// @desc    Reject review (Admin only)
// @route   PUT /api/reviews/:id/reject
// @access  Private/Admin
exports.rejectReview = asyncHandler(async (req, res, next) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return responseHelper.notFound(res, 'Review not found');
  }

  await review.reject(req.user.id);

  res.status(200).json({
    status: 'success',
    message: 'Review rejected successfully',
    data: {
      review
    }
  });
});