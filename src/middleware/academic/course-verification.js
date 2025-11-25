const Course = require('../../models/Course');
const Department = require('../../models/Department');
const logger = require('../../utils/logger/app-logger');

/**
 * Middleware to verify course existence and access
 */
const verifyCourseAccess = async (req, res, next) => {
  try {
    const courseId = req.params.courseId || req.body.courseId;
    
    if (!courseId) {
      return next();
    }

    const course = await Course.findById(courseId)
      .populate('department', 'name code');

    if (!course) {
      return res.status(404).json({
        status: 'error',
        message: 'Course not found'
      });
    }

    if (!course.isActive) {
      return res.status(410).json({
        status: 'error',
        message: 'Course is no longer active'
      });
    }

    // Check if user has access to this course/department
    if (req.user.role === 'faculty' || req.user.role === 'admin') {
      // Faculty and admin can access any course
      req.course = course;
      return next();
    }

    if (req.user.role === 'student') {
      // Students can only access courses from their department
      // or courses they're enrolled in
      const studentDepartment = req.user.department;
      
      if (course.department._id.toString() !== studentDepartment?.toString()) {
        return res.status(403).json({
          status: 'error',
          message: 'Access to this course is restricted'
        });
      }
    }

    req.course = course;
    next();
  } catch (error) {
    logger.error('Course verification error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error verifying course access'
    });
  }
};

/**
 * Middleware to check if user can modify course materials
 */
const checkCourseModificationRights = async (req, res, next) => {
  try {
    const courseId = req.params.courseId || req.params.id;
    
    if (!courseId) {
      return next();
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        status: 'error',
        message: 'Course not found'
      });
    }

    // Only faculty teaching the course or admins can modify
    if (req.user.role === 'admin') {
      return next();
    }

    if (req.user.role === 'faculty') {
      const isTeachingCourse = course.professor.email === req.user.email ||
                              course.coursesTeaching?.some(ct => 
                                ct.professor?.email === req.user.email
                              );

      if (isTeachingCourse) {
        return next();
      }
    }

    return res.status(403).json({
      status: 'error',
      message: 'Insufficient permissions to modify this course'
    });
  } catch (error) {
    logger.error('Course modification rights check error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error checking course modification rights'
    });
  }
};

/**
 * Middleware to validate course-book relationships
 */
const validateCourseBookRelationship = async (req, res, next) => {
  try {
    const { courseId, bookId } = req.params;

    if (!courseId || !bookId) {
      return res.status(400).json({
        status: 'error',
        message: 'Course ID and Book ID are required'
      });
    }

    const course = await Course.findById(courseId);
    
    if (!course) {
      return res.status(404).json({
        status: 'error',
        message: 'Course not found'
      });
    }

    // Check if book is already in course
    const bookInCourse = course.requiredBooks.find(
      rb => rb.book.toString() === bookId
    );

    if (bookInCourse) {
      return res.status(409).json({
        status: 'error',
        message: 'Book is already in this course'
      });
    }

    req.course = course;
    next();
  } catch (error) {
    logger.error('Course-book relationship validation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error validating course-book relationship'
    });
  }
};

/**
 * Middleware to check semester validity for course operations
 */
const checkSemesterValidity = (req, res, next) => {
  try {
    const { semester, year } = req.body;

    if (semester && year) {
      const currentYear = new Date().getFullYear();
      
      // Validate year (shouldn't be more than 1 year in the past/future)
      if (year < currentYear - 1 || year > currentYear + 1) {
        return res.status(400).json({
          status: 'error',
          message: 'Invalid course year'
        });
      }

      // Validate semester format
      const validSemesters = ['fall', 'spring', 'summer', 'winter'];
      if (!validSemesters.includes(semester.toLowerCase())) {
        return res.status(400).json({
          status: 'error',
          message: 'Invalid semester. Must be fall, spring, summer, or winter'
        });
      }
    }

    next();
  } catch (error) {
    logger.error('Semester validity check error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error checking semester validity'
    });
  }
};

/**
 * Middleware to get current active courses
 */
const getActiveCourses = async (req, res, next) => {
  try {
    const currentSemester = getCurrentSemester();
    const [season, year] = currentSemester.split(' ');

    const activeCourses = await Course.find({
      isActive: true,
      semester: season.toLowerCase(),
      year: parseInt(year)
    })
    .populate('department', 'name code')
    .select('code name department professor enrollment');

    req.activeCourses = activeCourses;
    next();
  } catch (error) {
    logger.error('Get active courses error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving active courses'
    });
  }
};

// Helper function to get current semester
const getCurrentSemester = () => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  if (month >= 1 && month <= 5) {
    return `Spring ${year}`;
  } else if (month >= 6 && month <= 8) {
    return `Summer ${year}`;
  } else {
    return `Fall ${year}`;
  }
};

module.exports = {
  verifyCourseAccess,
  checkCourseModificationRights,
  validateCourseBookRelationship,
  checkSemesterValidity,
  getActiveCourses
};