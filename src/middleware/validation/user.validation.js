const { body, param, query } = require('express-validator');
const User = require('../../models/User');

const userValidation = {
  // Validation for user registration
  register: [
    body('universityId')
      .notEmpty()
      .withMessage('University ID is required')
      .isLength({ min: 3, max: 20 })
      .withMessage('University ID must be between 3 and 20 characters')
      .custom(async (value) => {
        const existingUser = await User.findOne({ universityId: value });
        if (existingUser) {
          throw new Error('University ID already exists');
        }
        return true;
      }),

    body('email')
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail()
      .custom(async (value) => {
        const existingUser = await User.findOne({ email: value });
        if (existingUser) {
          throw new Error('Email already exists');
        }
        return true;
      }),

    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

    body('firstName')
      .notEmpty()
      .withMessage('First name is required')
      .isLength({ min: 2, max: 50 })
      .withMessage('First name must be between 2 and 50 characters')
      .trim()
      .escape(),

    body('lastName')
      .notEmpty()
      .withMessage('Last name is required')
      .isLength({ min: 2, max: 50 })
      .withMessage('Last name must be between 2 and 50 characters')
      .trim()
      .escape(),

    body('role')
      .isIn(['student', 'faculty', 'admin'])
      .withMessage('Role must be student, faculty, or admin'),

    body('department')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Department must not exceed 100 characters')
      .trim()
      .escape(),

    body('program')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Program must not exceed 100 characters')
      .trim()
      .escape()
  ],

  // Validation for user login
  login: [
    body('universityId')
      .notEmpty()
      .withMessage('University ID is required'),

    body('password')
      .notEmpty()
      .withMessage('Password is required')
  ],

  // Validation for updating user profile
  updateProfile: [
    body('firstName')
      .optional()
      .isLength({ min: 2, max: 50 })
      .withMessage('First name must be between 2 and 50 characters')
      .trim()
      .escape(),

    body('lastName')
      .optional()
      .isLength({ min: 2, max: 50 })
      .withMessage('Last name must be between 2 and 50 characters')
      .trim()
      .escape(),

    body('phone')
      .optional()
      .isMobilePhone()
      .withMessage('Please provide a valid phone number')
      .trim(),

    body('department')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Department must not exceed 100 characters')
      .trim()
      .escape(),

    body('program')
      .optional()
      .isLength({ max: 100 })
      .withMessage('Program must not exceed 100 characters')
      .trim()
      .escape(),

    body('semester')
      .optional()
      .isLength({ max: 50 })
      .withMessage('Semester must not exceed 50 characters')
      .trim()
      .escape()
  ],

  // Validation for changing password
  changePassword: [
    body('currentPassword')
      .notEmpty()
      .withMessage('Current password is required'),

    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number')
      .custom((value, { req }) => {
        if (value === req.body.currentPassword) {
          throw new Error('New password must be different from current password');
        }
        return true;
      })
  ],

  // Validation for user ID parameter
  userIdParam: [
    param('id')
      .isMongoId()
      .withMessage('Invalid user ID format')
  ],

  // Validation for search users query
  searchUsers: [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),

    query('role')
      .optional()
      .isIn(['student', 'faculty', 'admin', 'staff'])
      .withMessage('Role must be student, faculty, admin, or staff'),

    query('isActive')
      .optional()
      .isBoolean()
      .withMessage('isActive must be a boolean value'),

    query('isVerified')
      .optional()
      .isBoolean()
      .withMessage('isVerified must be a boolean value')
  ],

  // Validation for forgot password
  forgotPassword: [
    body('email')
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail()
  ],

  // Validation for reset password
  resetPassword: [
    body('token')
      .notEmpty()
      .withMessage('Reset token is required'),

    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters long')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number')
  ]
};

module.exports = userValidation;