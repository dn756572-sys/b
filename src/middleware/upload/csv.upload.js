const multer = require('multer');
const path = require('path');
const fs = require('fs');
const csv = require('csv-parser');
const stream = require('stream');

// Ensure upload directory exists
const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'csv');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for CSV uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'csv-' + uniqueSuffix + '.csv');
  }
});

// File filter for CSV files
const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'text/csv',
    'application/vnd.ms-excel',
    'text/plain'
  ];

  const isCSV = file.mimetype.includes('csv') || 
                file.originalname.toLowerCase().endsWith('.csv');

  if (allowedMimes.includes(file.mimetype) || isCSV) {
    cb(null, true);
  } else {
    cb(new Error('Only CSV files are allowed.'), false);
  }
};

// Multer configuration for CSV files
const uploadCSV = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for CSV files
    files: 1 // Only one file at a time
  },
  fileFilter: fileFilter
});

/**
 * Parse CSV file and return data
 * @param {string} filePath - Path to CSV file
 * @param {Object} options - CSV parsing options
 * @returns {Promise<Array>} Parsed data
 */
const parseCSV = (filePath, options = {}) => {
  return new Promise((resolve, reject) => {
    const results = [];
    
    const defaultOptions = {
      mapHeaders: ({ header }) => header.trim(),
      mapValues: ({ value }) => value.trim(),
      skipEmptyLines: true,
      ...options
    };

    fs.createReadStream(filePath)
      .pipe(csv(defaultOptions))
      .on('data', (data) => results.push(data))
      .on('end', () => {
        // Clean up file after parsing
        fs.unlink(filePath, (err) => {
          if (err) console.error('Error deleting CSV file:', err);
        });
        resolve(results);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
};

/**
 * Parse CSV from buffer (for in-memory processing)
 * @param {Buffer} buffer - CSV file buffer
 * @param {Object} options - CSV parsing options
 * @returns {Promise<Array>} Parsed data
 */
const parseCSVFromBuffer = (buffer, options = {}) => {
  return new Promise((resolve, reject) => {
    const results = [];
    
    const defaultOptions = {
      mapHeaders: ({ header }) => header.trim(),
      mapValues: ({ value }) => value.trim(),
      skipEmptyLines: true,
      ...options
    };

    const bufferStream = new stream.PassThrough();
    bufferStream.end(buffer);

    bufferStream
      .pipe(csv(defaultOptions))
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', (error) => reject(error));
  });
};

/**
 * Validate CSV structure for specific use cases
 */
const csvValidators = {
  // Validate books CSV structure
  validateBooksCSV: (data) => {
    const requiredFields = ['isbn', 'title', 'authors', 'publisher', 'price', 'quantity'];
    const errors = [];

    data.forEach((row, index) => {
      const rowNumber = index + 2; // +2 because of header row and 0-based index

      // Check required fields
      requiredFields.forEach(field => {
        if (!row[field] || row[field].toString().trim() === '') {
          errors.push(`Row ${rowNumber}: Missing required field '${field}'`);
        }
      });

      // Validate ISBN format
      if (row.isbn && !isValidISBN(row.isbn)) {
        errors.push(`Row ${rowNumber}: Invalid ISBN format '${row.isbn}'`);
      }

      // Validate price
      if (row.price && isNaN(parseFloat(row.price))) {
        errors.push(`Row ${rowNumber}: Invalid price '${row.price}'`);
      }

      // Validate quantity
      if (row.quantity && (!Number.isInteger(parseFloat(row.quantity)) || parseFloat(row.quantity) < 0)) {
        errors.push(`Row ${rowNumber}: Invalid quantity '${row.quantity}'`);
      }
    });

    return errors;
  },

  // Validate users CSV structure
  validateUsersCSV: (data) => {
    const requiredFields = ['universityId', 'email', 'firstName', 'lastName', 'role'];
    const errors = [];

    data.forEach((row, index) => {
      const rowNumber = index + 2;

      // Check required fields
      requiredFields.forEach(field => {
        if (!row[field] || row[field].toString().trim() === '') {
          errors.push(`Row ${rowNumber}: Missing required field '${field}'`);
        }
      });

      // Validate email format
      if (row.email && !isValidEmail(row.email)) {
        errors.push(`Row ${rowNumber}: Invalid email format '${row.email}'`);
      }

      // Validate role
      const validRoles = ['student', 'faculty', 'admin'];
      if (row.role && !validRoles.includes(row.role.toLowerCase())) {
        errors.push(`Row ${rowNumber}: Invalid role '${row.role}'. Must be one of: ${validRoles.join(', ')}`);
      }
    });

    return errors;
  },

  // Validate courses CSV structure
  validateCoursesCSV: (data) => {
    const requiredFields = ['code', 'name', 'department', 'credits', 'semester', 'year'];
    const errors = [];

    data.forEach((row, index) => {
      const rowNumber = index + 2;

      // Check required fields
      requiredFields.forEach(field => {
        if (!row[field] || row[field].toString().trim() === '') {
          errors.push(`Row ${rowNumber}: Missing required field '${field}'`);
        }
      });

      // Validate credits
      if (row.credits && (isNaN(parseFloat(row.credits)) || parseFloat(row.credits) <= 0)) {
        errors.push(`Row ${rowNumber}: Invalid credits '${row.credits}'`);
      }

      // Validate year
      if (row.year && (isNaN(parseInt(row.year)) || parseInt(row.year) < 2000 || parseInt(row.year) > 2030)) {
        errors.push(`Row ${rowNumber}: Invalid year '${row.year}'`);
      }

      // Validate semester
      const validSemesters = ['fall', 'spring', 'summer', 'winter'];
      if (row.semester && !validSemesters.includes(row.semester.toLowerCase())) {
        errors.push(`Row ${rowNumber}: Invalid semester '${row.semester}'. Must be one of: ${validSemesters.join(', ')}`);
      }
    });

    return errors;
  }
};

// Helper functions
const isValidISBN = (isbn) => {
  // Basic ISBN validation (can be enhanced)
  const isbnRegex = /^(?:\d{9}[\dX]|\d{13})$/;
  return isbnRegex.test(isbn.replace(/[-]/g, ''));
};

const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Error handling middleware for CSV uploads
const handleCSVUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'error',
        message: 'CSV file too large. Maximum size is 5MB.'
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        status: 'error',
        message: 'Only one CSV file allowed per upload.'
      });
    }
  }

  if (error.message.includes('Only CSV files are allowed')) {
    return res.status(400).json({
      status: 'error',
      message: error.message
    });
  }

  next(error);
};

module.exports = {
  uploadCSV,
  parseCSV,
  parseCSVFromBuffer,
  csvValidators,
  handleCSVUploadError
};