const { body, param, query } = require('express-validator');
const Book = require('../../models/Book');
const Category = require('../../models/Category');
const Author = require('../../models/Author');
const Publisher = require('../../models/Publisher');

const bookValidation = {
  // Validation for creating a book
  createBook: [
    body('isbn')
      .notEmpty()
      .withMessage('ISBN is required')
      .isISBN()
      .withMessage('Please provide a valid ISBN')
      .custom(async (value) => {
        const existingBook = await Book.findOne({ isbn: value });
        if (existingBook) {
          throw new Error('Book with this ISBN already exists');
        }
        return true;
      }),

    body('title')
      .notEmpty()
      .withMessage('Book title is required')
      .isLength({ min: 1, max: 255 })
      .withMessage('Title must be between 1 and 255 characters')
      .trim()
      .escape(),

    body('authors')
      .isArray({ min: 1 })
      .withMessage('At least one author is required')
      .custom(async (authors) => {
        for (const authorId of authors) {
          const author = await Author.findById(authorId);
          if (!author) {
            throw new Error(`Author with ID ${authorId} not found`);
          }
        }
        return true;
      }),

    body('publisher')
      .notEmpty()
      .withMessage('Publisher is required')
      .isMongoId()
      .withMessage('Invalid publisher ID')
      .custom(async (publisherId) => {
        const publisher = await Publisher.findById(publisherId);
        if (!publisher) {
          throw new Error('Publisher not found');
        }
        return true;
      }),

    body('price.original')
      .isFloat({ min: 0 })
      .withMessage('Original price must be a positive number'),

    body('price.discounted')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Discounted price must be a positive number'),

    body('price.studentDiscount')
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage('Student discount must be between 0 and 100'),

    body('inventory.quantity')
      .isInt({ min: 0 })
      .withMessage('Inventory quantity must be a non-negative integer'),

    body('inventory.lowStockThreshold')
      .isInt({ min: 0 })
      .withMessage('Low stock threshold must be a non-negative integer'),

    body('categories')
      .optional()
      .isArray()
      .withMessage('Categories must be an array')
      .custom(async (categories) => {
        for (const categoryId of categories) {
          const category = await Category.findById(categoryId);
          if (!category) {
            throw new Error(`Category with ID ${categoryId} not found`);
          }
        }
        return true;
      }),

    body('publicationYear')
      .isInt({ min: 1900, max: new Date().getFullYear() + 1 })
      .withMessage('Publication year must be a valid year'),

    body('specifications.format')
      .optional()
      .isIn(['hardcover', 'paperback', 'ebook', 'spiral'])
      .withMessage('Format must be hardcover, paperback, ebook, or spiral'),

    body('specifications.pages')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Number of pages must be a positive integer'),

    body('academicInfo.isRequired')
      .optional()
      .isBoolean()
      .withMessage('isRequired must be a boolean value'),

    body('academicInfo.requirementLevel')
      .optional()
      .isIn(['required', 'recommended', 'optional'])
      .withMessage('Requirement level must be required, recommended, or optional')
  ],

  // Validation for updating a book
  updateBook: [
    body('isbn')
      .optional()
      .isISBN()
      .withMessage('Please provide a valid ISBN')
      .custom(async (value, { req }) => {
        const existingBook = await Book.findOne({ 
          isbn: value, 
          _id: { $ne: req.params.id } 
        });
        if (existingBook) {
          throw new Error('Book with this ISBN already exists');
        }
        return true;
      }),

    body('title')
      .optional()
      .isLength({ min: 1, max: 255 })
      .withMessage('Title must be between 1 and 255 characters')
      .trim()
      .escape(),

    body('price.original')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Original price must be a positive number'),

    body('price.discounted')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Discounted price must be a positive number'),

    body('price.studentDiscount')
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage('Student discount must be between 0 and 100'),

    body('inventory.quantity')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Inventory quantity must be a non-negative integer'),

    body('status')
      .optional()
      .isIn(['active', 'inactive', 'out_of_stock', 'discontinued'])
      .withMessage('Status must be active, inactive, out_of_stock, or discontinued')
  ],

  // Validation for book ID parameter
  bookIdParam: [
    param('id')
      .isMongoId()
      .withMessage('Invalid book ID format')
  ],

  // Validation for book search query
  searchBooks: [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),

    query('minPrice')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Minimum price must be a positive number'),

    query('maxPrice')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Maximum price must be a positive number'),

    query('format')
      .optional()
      .isIn(['hardcover', 'paperback', 'ebook', 'spiral'])
      .withMessage('Format must be hardcover, paperback, ebook, or spiral'),

    query('status')
      .optional()
      .isIn(['active', 'inactive', 'out_of_stock', 'discontinued'])
      .withMessage('Status must be active, inactive, out_of_stock, or discontinued'),

    query('requiredOnly')
      .optional()
      .isBoolean()
      .withMessage('requiredOnly must be a boolean value')
  ],

  // Validation for inventory update
  updateInventory: [
    body('quantity')
      .isInt()
      .withMessage('Quantity must be an integer'),

    body('type')
      .isIn(['sale', 'restock', 'adjustment'])
      .withMessage('Type must be sale, restock, or adjustment'),

    body('reason')
      .optional()
      .isLength({ max: 500 })
      .withMessage('Reason must not exceed 500 characters')
      .trim()
      .escape()
  ],

  // Validation for book reviews query
  getReviews: [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('Limit must be between 1 and 50'),

    query('sort')
      .optional()
      .isIn(['recent', 'rating_high', 'rating_low', 'helpful'])
      .withMessage('Sort must be recent, rating_high, rating_low, or helpful')
  ]
};

module.exports = bookValidation;