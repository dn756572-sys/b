const asyncHandler = require('../middleware/error/async-handler');
const Category = require('../models/Category');
const Book = require('../models/Book');
const responseHelper = require('../utils/helpers/response-helper');

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
exports.getCategories = asyncHandler(async (req, res, next) => {
  const { includeBooks, featuredOnly } = req.query;

  let filter = { isActive: true };
  if (featuredOnly === 'true') {
    filter['metadata.featured'] = true;
  }

  let categories = await Category.find(filter).sort({ name: 1 });

  if (includeBooks === 'true') {
    categories = await Promise.all(
      categories.map(async (category) => {
        const bookCount = await Book.countDocuments({
          categories: category._id,
          status: 'active'
        });
        const categoryObj = category.toObject();
        categoryObj.bookCount = bookCount;
        return categoryObj;
      })
    );
  }

  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: {
      categories
    }
  });
});

// @desc    Get single category
// @route   GET /api/categories/:id
// @access  Public
exports.getCategory = asyncHandler(async (req, res, next) => {
  const category = await Category.findById(req.params.id);

  if (!category) {
    return responseHelper.notFound(res, 'Category not found');
  }

  // Get books in this category
  const books = await Book.find({
    categories: category._id,
    status: 'active'
  })
    .populate('authors', 'name')
    .populate('publisher', 'name')
    .limit(20)
    .sort({ title: 1 });

  const categoryWithBooks = {
    ...category.toObject(),
    books
  };

  res.status(200).json({
    status: 'success',
    data: {
      category: categoryWithBooks
    }
  });
});

// @desc    Create category (Admin only)
// @route   POST /api/categories
// @access  Private/Admin
exports.createCategory = asyncHandler(async (req, res, next) => {
  const category = await Category.create(req.body);

  res.status(201).json({
    status: 'success',
    message: 'Category created successfully',
    data: {
      category
    }
  });
});

// @desc    Update category (Admin only)
// @route   PUT /api/categories/:id
// @access  Private/Admin
exports.updateCategory = asyncHandler(async (req, res, next) => {
  const category = await Category.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  );

  if (!category) {
    return responseHelper.notFound(res, 'Category not found');
  }

  res.status(200).json({
    status: 'success',
    message: 'Category updated successfully',
    data: {
      category
    }
  });
});

// @desc    Delete category (Admin only)
// @route   DELETE /api/categories/:id
// @access  Private/Admin
exports.deleteCategory = asyncHandler(async (req, res, next) => {
  const category = await Category.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );

  if (!category) {
    return responseHelper.notFound(res, 'Category not found');
  }

  res.status(200).json({
    status: 'success',
    message: 'Category deleted successfully'
  });
});

// @desc    Get category statistics
// @route   GET /api/categories/:id/stats
// @access  Public
exports.getCategoryStats = asyncHandler(async (req, res, next) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    return responseHelper.notFound(res, 'Category not found');
  }

  const stats = await Book.aggregate([
    {
      $match: {
        categories: category._id,
        status: 'active'
      }
    },
    {
      $group: {
        _id: null,
        totalBooks: { $sum: 1 },
        totalInventory: { $sum: '$inventory.quantity' },
        totalValue: {
          $sum: {
            $multiply: [
              '$inventory.quantity',
              { $ifNull: ['$price.discounted', '$price.original'] }
            ]
          }
        },
        averagePrice: {
          $avg: { $ifNull: ['$price.discounted', '$price.original'] }
        },
        lowStockBooks: {
          $sum: {
            $cond: [
              { $lte: ['$inventory.quantity', '$inventory.lowStockThreshold'] },
              1,
              0
            ]
          }
        }
      }
    }
  ]);

  const result = stats[0] || {
    totalBooks: 0,
    totalInventory: 0,
    totalValue: 0,
    averagePrice: 0,
    lowStockBooks: 0
  };

  res.status(200).json({
    status: 'success',
    data: {
      category: category.name,
      stats: result
    }
  });
});