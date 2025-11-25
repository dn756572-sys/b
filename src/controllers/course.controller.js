const asyncHandler = require('../middleware/error/async-handler');
const Course = require('../models/Course');
const Book = require('../models/Book');
const Department = require('../models/Department');
const responseHelper = require('../utils/helpers/response-helper');

// @desc    Get all courses
// @route   GET /api/courses
// @access  Public
exports.getCourses = asyncHandler(async (req, res, next) => {
  const { 
    page = 1, 
    limit = 10, 
    department, 
    semester, 
    year, 
    level,
    includeBooks = false
  } = req.query;

  const filter = { isActive: true };
  
  if (department) filter.department = department;
  if (semester) filter.semester = semester;
  if (year) filter.year = parseInt(year);
  if (level) filter.level = level;

  const skip = (page - 1) * limit;

  let query = Course.find(filter)
    .populate('department', 'name code')
    .populate('requiredBooks.book', 'title isbn coverImage price')
    .sort({ code: 1 })
    .skip(skip)
    .limit(parseInt(limit));

  const [courses, total] = await Promise.all([
    query,
    Course.countDocuments(filter)
  ]);

  res.status(200).json({
    status: 'success',
    results: courses.length,
    data: {
      courses,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    }
  });
});

// @desc    Get single course
// @route   GET /api/courses/:id
// @access  Public
exports.getCourse = asyncHandler(async (req, res, next) => {
  const course = await Course.findById(req.params.id)
    .populate('department', 'name code description')
    .populate('requiredBooks.book', 'title isbn coverImage price authors publisher inventory')
    .populate({
      path: 'requiredBooks.book',
      populate: [
        { path: 'authors', select: 'name' },
        { path: 'publisher', select: 'name' }
      ]
    });

  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  res.status(200).json({
    status: 'success',
    data: {
      course
    }
  });
});

// @desc    Get courses by department
// @route   GET /api/courses/department/:departmentId
// @access  Public
exports.getDepartmentCourses = asyncHandler(async (req, res, next) => {
  const { departmentId } = req.params;
  const { semester, year } = req.query;

  const filter = { 
    department: departmentId, 
    isActive: true 
  };

  if (semester) filter.semester = semester;
  if (year) filter.year = parseInt(year);

  const courses = await Course.find(filter)
    .populate('department', 'name code')
    .populate('requiredBooks.book', 'title isbn coverImage')
    .sort({ code: 1 });

  res.status(200).json({
    status: 'success',
    results: courses.length,
    data: {
      courses
    }
  });
});

// @desc    Get books for a course
// @route   GET /api/courses/:id/books
// @access  Public
exports.getCourseBooks = asyncHandler(async (req, res, next) => {
  const course = await Course.findById(req.params.id)
    .populate('requiredBooks.book');

  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  const requiredBooks = course.requiredBooks.map(item => ({
    ...item.book.toObject(),
    requirementType: item.requirementType,
    notes: item.notes
  }));

  res.status(200).json({
    status: 'success',
    results: requiredBooks.length,
    data: {
      books: requiredBooks
    }
  });
});

// @desc    Create course
// @route   POST /api/courses
// @access  Private/Faculty,Admin
exports.createCourse = asyncHandler(async (req, res, next) => {
  const courseData = {
    ...req.body,
    metadata: {
      createdBy: req.user.id
    }
  };

  const course = await Course.create(courseData);

  await course.populate('department', 'name code');

  res.status(201).json({
    status: 'success',
    message: 'Course created successfully',
    data: {
      course
    }
  });
});

// @desc    Update course
// @route   PUT /api/courses/:id
// @access  Private/Faculty,Admin
exports.updateCourse = asyncHandler(async (req, res, next) => {
  const course = await Course.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  ).populate('department', 'name code');

  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  res.status(200).json({
    status: 'success',
    message: 'Course updated successfully',
    data: {
      course
    }
  });
});

// @desc    Delete course
// @route   DELETE /api/courses/:id
// @access  Private/Admin
exports.deleteCourse = asyncHandler(async (req, res, next) => {
  const course = await Course.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );

  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  res.status(200).json({
    status: 'success',
    message: 'Course deleted successfully'
  });
});

// @desc    Add book to course
// @route   POST /api/courses/:id/books
// @access  Private/Faculty,Admin
exports.addBookToCourse = asyncHandler(async (req, res, next) => {
  const { bookId, requirementType = 'required', notes = '' } = req.body;

  const course = await Course.findById(req.params.id);
  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  // Check if book exists
  const book = await Book.findById(bookId);
  if (!book) {
    return responseHelper.notFound(res, 'Book not found');
  }

  // Check if book is already in course
  const existingBook = course.requiredBooks.find(
    item => item.book.toString() === bookId
  );

  if (existingBook) {
    return responseHelper.badRequest(res, 'Book is already in this course');
  }

  await course.addRequiredBook(bookId, requirementType, notes);

  await course.populate('requiredBooks.book', 'title isbn coverImage price');

  res.status(200).json({
    status: 'success',
    message: 'Book added to course successfully',
    data: {
      course
    }
  });
});

// @desc    Remove book from course
// @route   DELETE /api/courses/:id/books/:bookId
// @access  Private/Faculty,Admin
exports.removeBookFromCourse = asyncHandler(async (req, res, next) => {
  const { id, bookId } = req.params;

  const course = await Course.findById(id);
  if (!course) {
    return responseHelper.notFound(res, 'Course not found');
  }

  await course.removeRequiredBook(bookId);

  await course.populate('requiredBooks.book', 'title isbn coverImage price');

  res.status(200).json({
    status: 'success',
    message: 'Book removed from course successfully',
    data: {
      course
    }
  });
});