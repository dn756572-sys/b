const { responseHelper } = require('../../utils/helpers/response-helper');

const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return responseHelper.unauthorized(res, 'Authentication required');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return responseHelper.forbidden(res, 'Insufficient permissions');
    }

    next();
  };
};

// Specific role authorizations
const authorizeStudent = authorize('Student');
const authorizeFaculty = authorize('Faculty');
const authorizeAdmin = authorize('Admin');
const authorizeStaff = authorize('Staff');

// Combined authorizations
const authorizeAcademic = authorize('Student', 'Faculty');
const authorizeEmployee = authorize('Faculty', 'Admin', 'Staff');

module.exports = {
  authorize,
  authorizeStudent,
  authorizeFaculty,
  authorizeAdmin,
  authorizeStaff,
  authorizeAcademic,
  authorizeEmployee
};