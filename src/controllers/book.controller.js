const Book = require('../models/Book');
const { responseHelper } = require('../utils/helpers/response-helper');
const { paginationHelper } = require('../utils/helpers/pagination-helper');
const logger = require('../utils/logger/app-logger');

const bookController = {
  getAllBooks: async (req, res) => {
    try {
      const { page = 1, limit = 12, search, category, publisher, minPrice, maxPrice, bookType } = req.query;
      
      const filters = {};
      if (category) filters.categoryId = parseInt(category);
      if (publisher) filters.publisherId = parseInt(publisher);
      if (minPrice) filters.minPrice = parseFloat(minPrice);
      if (maxPrice) filters.maxPrice = parseFloat(maxPrice);
      if (bookType) filters.bookType = bookType;

      const books = await Book.searchBooks(search, filters, parseInt(page), parseInt(limit));
      
      const totalCount = await Book.getTotalCount(filters, search);
      const pagination = paginationHelper(parseInt(page), parseInt(limit), totalCount);

      responseHelper.success(res, {
        books,
        pagination
      });

    } catch (error) {
      logger.error('Get all books error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getBookById: async (req, res) => {
    try {
      const { id } = req.params;
      
      const book = await Book.findById(parseInt(id));
      if (!book) {
        return responseHelper.error(res, 'Book not found', 404);
      }

      // Get book variants
      const variants = await Book.getBookVariants(parseInt(id));
      
      // Get related books
      const relatedBooks = await Book.getRelatedBooks(parseInt(id));

      responseHelper.success(res, {
        book: {
          ...book,
          variants,
          relatedBooks
        }
      });

    } catch (error) {
      logger.error('Get book by ID error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getFeaturedBooks: async (req, res) => {
    try {
      const { limit = 8 } = req.query;
      
      const books = await Book.getFeaturedBooks(parseInt(limit));

      responseHelper.success(res, {
        books
      });

    } catch (error) {
      logger.error('Get featured books error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  getBooksByCategory: async (req, res) => {
    try {
      const { categoryId } = req.params;
      const { page = 1, limit = 12 } = req.query;
      
      const books = await Book.getBooksByCategory(parseInt(categoryId), parseInt(page), parseInt(limit));
      
      const totalCount = await Book.getCountByCategory(parseInt(categoryId));
      const pagination = paginationHelper(parseInt(page), parseInt(limit), totalCount);

      responseHelper.success(res, {
        books,
        pagination
      });

    } catch (error) {
      logger.error('Get books by category error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  searchBooks: async (req, res) => {
    try {
      const { q, page = 1, limit = 12 } = req.query;
      
      if (!q) {
        return responseHelper.error(res, 'Search query is required', 400);
      }

      const books = await Book.searchBooks(q, {}, parseInt(page), parseInt(limit));
      
      const totalCount = await Book.getSearchCount(q);
      const pagination = paginationHelper(parseInt(page), parseInt(limit), totalCount);

      responseHelper.success(res, {
        books,
        pagination,
        searchQuery: q
      });

    } catch (error) {
      logger.error('Search books error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  createBook: async (req, res) => {
    try {
      const bookData = req.body;
      
      const book = await Book.create(bookData);

      responseHelper.success(res, {
        message: 'Book created successfully',
        book
      }, 201);

    } catch (error) {
      logger.error('Create book error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  updateBook: async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;
      
      const book = await Book.update(parseInt(id), updateData);

      responseHelper.success(res, {
        message: 'Book updated successfully',
        book
      });

    } catch (error) {
      logger.error('Update book error:', error);
      responseHelper.error(res, error.message, 500);
    }
  },

  deleteBook: async (req, res) => {
    try {
      const { id } = req.params;
      
      await Book.delete(parseInt(id));

      responseHelper.success(res, {
        message: 'Book deleted successfully'
      });

    } catch (error) {
      logger.error('Delete book error:', error);
      responseHelper.error(res, error.message, 500);
    }
  }
};

module.exports = bookController;