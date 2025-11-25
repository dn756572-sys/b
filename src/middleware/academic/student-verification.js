const Student = require('../../models/Student');
const logger = require('../../utils/logger/app-logger');

/**
 * Middleware to verify student status and enrollment
 */
const verifyStudentStatus = async (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      return next();
    }

    const student = await Student.findById(req.user.id);
    
    if (!student) {
      return res.status(404).json({
        status: 'error',
        message: 'Student record not found'
      });
    }

    // Check if student is currently enrolled
    const currentYear = new Date().getFullYear();
    const isCurrentlyEnrolled = student.enrollmentYear <= currentYear && 
                               (!student.expectedGraduation || student.expectedGraduation >= currentYear);

    if (!isCurrentlyEnrolled) {
      return res.status(403).json({
        status: 'error',
        message: 'Student is not currently enrolled'
      });
    }

    // Add student information to request
    req.student = student;
    next();
  } catch (error) {
    logger.error('Student verification error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error verifying student status'
    });
  }
};

/**
 * Middleware to check if student can access course materials
 */
const checkCourseAccess = (requiredCourse = null) => {
  return async (req, res, next) => {
    try {
      if (req.user.role !== 'student') {
        return next();
      }

      const student = await Student.findById(req.user.id);
      
      if (!student) {
        return res.status(404).json({
          status: 'error',
          message: 'Student record not found'
        });
      }

      // If a specific course is required, check enrollment
      if (requiredCourse) {
        const isEnrolled = student.enrolledCourses.some(
          course => course.courseCode === requiredCourse
        );

        if (!isEnrolled) {
          return res.status(403).json({
            status: 'error',
            message: 'Student is not enrolled in this course'
          });
        }
      }

      next();
    } catch (error) {
      logger.error('Course access check error:', error);
      res.status(500).json({
        status: 'error',
        message: 'Error checking course access'
      });
    }
  };
};

/**
 * Middleware to verify student eligibility for discounts
 */
const verifyDiscountEligibility = async (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      return next();
    }

    const student = await Student.findById(req.user.id);
    
    if (!student) {
      return res.status(404).json({
        status: 'error',
        message: 'Student record not found'
      });
    }

    // Check financial aid status for additional discounts
    const hasFinancialAid = student.financialAid?.hasAid || false;
    const financialAidDiscount = student.financialAid?.discountPercentage || 0;

    // Add discount information to request
    req.studentDiscountInfo = {
      hasFinancialAid,
      financialAidDiscount,
      currentGPA: student.currentGPA,
      isEligibleForDiscounts: true // Basic student discount eligibility
    };

    next();
  } catch (error) {
    logger.error('Discount eligibility verification error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error verifying discount eligibility'
    });
  }
};

/**
 * Middleware to check semester access
 */
const checkSemesterAccess = (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      return next();
    }

    const currentSemester = getCurrentSemester();
    const studentSemester = req.user.semester;

    // Basic semester validation
    if (studentSemester && !isValidSemesterForCurrentTime(studentSemester)) {
      return res.status(403).json({
        status: 'error',
        message: 'Access not available for current semester'
      });
    }

    req.currentSemester = currentSemester;
    next();
  } catch (error) {
    logger.error('Semester access check error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error checking semester access'
    });
  }
};

/**
 * Get current semester based on date
 */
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

/**
 * Check if semester is valid for current time
 */
const isValidSemesterForCurrentTime = (semester) => {
  const currentSemester = getCurrentSemester();
  
  // Allow access to current and next semester materials
  const validSemesters = [currentSemester, getNextSemester(currentSemester)];
  
  return validSemesters.includes(semester);
};

/**
 * Get next semester
 */
const getNextSemester = (currentSemester) => {
  const [season, year] = currentSemester.split(' ');
  const yearNum = parseInt(year);

  switch (season) {
    case 'Spring':
      return `Summer ${yearNum}`;
    case 'Summer':
      return `Fall ${yearNum}`;
    case 'Fall':
      return `Spring ${yearNum + 1}`;
    default:
      return currentSemester;
  }
};

module.exports = {
  verifyStudentStatus,
  checkCourseAccess,
  verifyDiscountEligibility,
  checkSemesterAccess,
  getCurrentSemester
};