const express = require('express');
const {
  getBookReviews,
  createReview,
  updateReview,
  deleteReview,
  markHelpful,
  reportReview,
  getUserReviews,
  getPendingReviews,
  approveReview,
  rejectReview
} = require('../controllers/review.controller');
const { authenticate } = require('../middleware/auth/authenticate');
const { authorize } = require('../middleware/auth/authorize');

const router = express.Router();

// Public routes
router.get('/books/:bookId/reviews', getBookReviews);

// Authenticated user routes
router.use(authenticate);

router.get('/users/reviews', getUserReviews);
router.post('/books/:bookId/reviews', createReview);
router.put('/reviews/:id', updateReview);
router.delete('/reviews/:id', deleteReview);
router.post('/reviews/:id/helpful', markHelpful);
router.post('/reviews/:id/report', reportReview);

// Admin only routes
router.get('/reviews/pending', authorize('admin'), getPendingReviews);
router.put('/reviews/:id/approve', authorize('admin'), approveReview);
router.put('/reviews/:id/reject', authorize('admin'), rejectReview);

module.exports = router;