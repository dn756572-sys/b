const express = require('express');
const router = express.Router();
const bookController = require('../controllers/book.controller');
const authenticate = require('../middleware/auth/authenticate');
const { authorizeAdmin, authorizeStaff } = require('../middleware/auth/authorize');
const asyncHandler = require('../middleware/error/async-handler');

// Public routes
router.get('/', asyncHandler(bookController.getAllBooks));
router.get('/featured', asyncHandler(bookController.getFeaturedBooks));
router.get('/search', asyncHandler(bookController.searchBooks));
router.get('/category/:categoryId', asyncHandler(bookController.getBooksByCategory));
router.get('/:id', asyncHandler(bookController.getBookById));

// Protected routes (Admin/Staff only)
router.post('/', authenticate, authorizeAdmin, asyncHandler(bookController.createBook));
router.put('/:id', authenticate, authorizeAdmin, asyncHandler(bookController.updateBook));
router.delete('/:id', authenticate, authorizeAdmin, asyncHandler(bookController.deleteBook));

module.exports = router;