const { body, param, query } = require('express-validator');
const Book = require('../../models/Book');

const orderValidation = {
  // Validation for creating an order
  createOrder: [
    body('paymentMethod')
      .isIn(['credit_card', 'debit_card', 'paypal', 'university_billing', 'cash'])
      .withMessage('Payment method must be credit_card, debit_card, paypal, university_billing, or cash'),

    body('shippingAddress.street')
      .optional()
      .isLength({ max: 255 })
      .withMessage('Street must not exceed 255 characters')
      .trim()
      .escape(),

    body('shippingAddress.city')
      .optional()
      .isLength({ max: 100 })
      .withMessage('City must not exceed 100 characters')
      .trim()
      .escape(),

    body('shippingAddress.state')
      .optional()
      .isLength({ max: 100 })
      .withMessage('State must not exceed 100 characters')
      .trim()
      .escape(),

    body('shippingAddress.zipCode')
      .optional()
      .isPostalCode('any')
      .withMessage('Please provide a valid zip code'),

    body('shippingAddress.country')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Country must not exceed 100 characters')
      .trim()
      .escape(),

    body('shippingMethod')
      .isIn(['pickup', 'standard', 'express', 'overnight'])
      .withMessage('Shipping method must be pickup, standard, express, or overnight'),

    body('academicInfo.semester')
      .optional()
      .isLength({ max: 50 })
      .withMessage('Semester must not exceed 50 characters')
      .trim()
      .escape(),

    body('customerNotes')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Customer notes must not exceed 1000 characters')
      .trim()
      .escape()
  ],

  // Validation for order ID parameter
  orderIdParam: [
    param('id')
      .isMongoId()
      .withMessage('Invalid order ID format')
  ],

  // Validation for order search query
  searchOrders: [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('Limit must be between 1 and 50'),

    query('status')
      .optional()
      .isIn(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'])
      .withMessage('Invalid order status'),

    query('startDate')
      .optional()
      .isISO8601()
      .withMessage('Start date must be a valid ISO 8601 date'),

    query('endDate')
      .optional()
      .isISO8601()
      .withMessage('End date must be a valid ISO 8601 date')
  ],

  // Validation for updating order status
  updateOrderStatus: [
    body('status')
      .isIn(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'])
      .withMessage('Invalid order status'),

    body('internalNotes')
      .optional()
      .isLength({ max: 1000 })
      .withMessage('Internal notes must not exceed 1000 characters')
      .trim()
      .escape()
  ],

  // Validation for cart operations
  cartOperations: [
    body('bookId')
      .isMongoId()
      .withMessage('Invalid book ID format')
      .custom(async (bookId) => {
        const book = await Book.findById(bookId);
        if (!book || book.status !== 'active') {
          throw new Error('Book not available');
        }
        return true;
      }),

    body('quantity')
      .isInt({ min: 1 })
      .withMessage('Quantity must be a positive integer')
  ],

  // Validation for applying coupon
  applyCoupon: [
    body('code')
      .notEmpty()
      .withMessage('Coupon code is required')
      .isLength({ max: 20 })
      .withMessage('Coupon code must not exceed 20 characters')
      .trim()
      .escape()
  ],

  // Validation for payment operations
  paymentOperations: [
    body('orderId')
      .isMongoId()
      .withMessage('Invalid order ID format'),

    body('paymentMethod')
      .isIn(['credit_card', 'debit_card', 'paypal', 'university_billing'])
      .withMessage('Invalid payment method'),

    body('paymentIntentId')
      .optional()
      .isLength({ min: 1 })
      .withMessage('Payment intent ID is required')
  ],

  // Validation for refund operations
  refundOperations: [
    body('orderId')
      .isMongoId()
      .withMessage('Invalid order ID format'),

    body('refundAmount')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Refund amount must be a positive number'),

    body('reason')
      .optional()
      .isLength({ max: 500 })
      .withMessage('Reason must not exceed 500 characters')
      .trim()
      .escape()
  ]
};

module.exports = orderValidation;