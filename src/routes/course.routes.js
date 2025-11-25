const express = require('express');
const {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  getCourseBooks,
  addBookToCourse,
  removeBookFromCourse,
  getDepartmentCourses
} = require('../controllers/course.controller');
const { authenticate } = require('../middleware/auth/authenticate');
const { authorize } = require('../middleware/auth/authorize');

const router = express.Router();

// Public routes
router.get('/', getCourses);
router.get('/department/:departmentId', getDepartmentCourses);
router.get('/:id', getCourse);
router.get('/:id/books', getCourseBooks);

// Authenticated routes
router.use(authenticate);

// Faculty and Admin only routes
router.post('/', authorize('faculty', 'admin'), createCourse);
router.put('/:id', authorize('faculty', 'admin'), updateCourse);
router.delete('/:id', authorize('admin'), deleteCourse);
router.post('/:id/books', authorize('faculty', 'admin'), addBookToCourse);
router.delete('/:id/books/:bookId', authorize('faculty', 'admin'), removeBookFromCourse);

module.exports = router;