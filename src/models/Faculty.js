const sql = require('../config/database/sqlserver.config');

class Faculty {
  static async create(facultyData) {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // First create user
      const userRequest = new sql.Request(transaction);
      userRequest.input('UniversityID', sql.Int, facultyData.UniversityID);
      userRequest.input('UserCode', sql.VarChar(50), facultyData.EmployeeID);
      userRequest.input('Email', sql.VarChar(255), facultyData.Email);
      userRequest.input('PasswordHash', sql.VarChar(255), facultyData.PasswordHash);
      userRequest.input('FirstName', sql.NVarChar(100), facultyData.FirstName);
      userRequest.input('LastName', sql.NVarChar(100), facultyData.LastName);
      userRequest.input('Phone', sql.VarChar(20), facultyData.Phone);
      userRequest.input('DateOfBirth', sql.Date, facultyData.DateOfBirth);
      userRequest.input('Gender', sql.Char(1), facultyData.Gender);
      userRequest.input('UserType', sql.VarChar(20), 'Faculty');
      
      const userResult = await userRequest.query(`
        INSERT INTO Users (UniversityID, UserCode, Email, PasswordHash, FirstName, LastName, Phone, DateOfBirth, Gender, UserType)
        OUTPUT INSERTED.*
        VALUES (@UniversityID, @UserCode, @Email, @PasswordHash, @FirstName, @LastName, @Phone, @DateOfBirth, @Gender, @UserType)
      `);
      
      const user = userResult.recordset[0];
      
      // Then create faculty record
      const facultyRequest = new sql.Request(transaction);
      facultyRequest.input('FacultyID', sql.Int, user.UserID);
      facultyRequest.input('DepartmentID', sql.Int, facultyData.DepartmentID);
      facultyRequest.input('EmployeeID', sql.VarChar(50), facultyData.EmployeeID);
      facultyRequest.input('Designation', sql.NVarChar(100), facultyData.Designation);
      facultyRequest.input('OfficeRoom', sql.VarChar(20), facultyData.OfficeRoom);
      facultyRequest.input('OfficeHours', sql.NVarChar(200), facultyData.OfficeHours);
      facultyRequest.input('ExpertiseArea', sql.NVarChar(500), facultyData.ExpertiseArea);
      facultyRequest.input('IsHOD', sql.Bit, facultyData.IsHOD || 0);
      
      const facultyResult = await facultyRequest.query(`
        INSERT INTO Faculty (FacultyID, DepartmentID, EmployeeID, Designation, OfficeRoom, OfficeHours, ExpertiseArea, IsHOD)
        OUTPUT INSERTED.*
        VALUES (@FacultyID, @DepartmentID, @EmployeeID, @Designation, @OfficeRoom, @OfficeHours, @ExpertiseArea, @IsHOD)
      `);
      
      await transaction.commit();
      
      return {
        ...user,
        ...facultyResult.recordset[0]
      };
      
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async findById(facultyId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('FacultyID', sql.Int, facultyId)
      .query(`
        SELECT 
          u.*,
          f.*,
          d.DepartmentName,
          d.DepartmentCode,
          un.UniversityName
        FROM Users u
        INNER JOIN Faculty f ON u.UserID = f.FacultyID
        INNER JOIN Departments d ON f.DepartmentID = d.DepartmentID
        INNER JOIN Universities un ON d.UniversityID = un.UniversityID
        WHERE u.UserID = @FacultyID AND u.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async getTeachingCourses(facultyId, semester = null, academicYear = null) {
    const pool = await sql;
    
    let query = `
      SELECT 
        c.*,
        d.DepartmentName,
        COUNT(sc.StudentID) as EnrollmentCount
      FROM Courses c
      INNER JOIN Departments d ON c.DepartmentID = d.DepartmentID
      LEFT JOIN StudentCourses sc ON c.CourseID = sc.CourseID AND sc.Status = 'Enrolled'
      WHERE c.ProfessorID = @FacultyID
        AND c.IsActive = 1
    `;
    
    const request = pool.request()
      .input('FacultyID', sql.Int, facultyId);
    
    if (semester) {
      query += ` AND c.Semester = @Semester`;
      request.input('Semester', sql.Int, semester);
    }
    
    if (academicYear) {
      query += ` AND c.AcademicYear = @AcademicYear`;
      request.input('AcademicYear', sql.Int, academicYear);
    }
    
    query += ` GROUP BY c.CourseID, c.CourseCode, c.CourseName, c.Credits, c.Semester, c.AcademicYear, d.DepartmentName
               ORDER BY c.AcademicYear DESC, c.Semester DESC`;
    
    const result = await request.query(query);
    return result.recordset;
  }

  static async getRecommendedBooks(facultyId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('FacultyID', sql.Int, facultyId)
      .query(`
        SELECT 
          cb.*,
          c.CourseCode,
          c.CourseName,
          b.Title,
          b.ISBN13,
          b.Author,
          bv.Price,
          bv.StockQuantity
        FROM CourseBooks cb
        INNER JOIN Courses c ON cb.CourseID = c.CourseID
        INNER JOIN Books b ON cb.BookID = b.BookID
        INNER JOIN BookVariants bv ON b.BookID = bv.BookID AND bv.VariantType = 'New'
        WHERE cb.RecommendedByFacultyID = @FacultyID
          AND cb.IsActive = 1
        ORDER BY c.CourseCode, cb.BookType
      `);
    
    return result.recordset;
  }

  static async getFacultyByDepartment(departmentId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('DepartmentID', sql.Int, departmentId)
      .query(`
        SELECT 
          u.UserID,
          u.FirstName,
          u.LastName,
          u.Email,
          u.Phone,
          f.Designation,
          f.OfficeRoom,
          f.OfficeHours,
          f.IsHOD
        FROM Users u
        INNER JOIN Faculty f ON u.UserID = f.FacultyID
        WHERE f.DepartmentID = @DepartmentID
          AND u.IsActive = 1
        ORDER BY f.IsHOD DESC, u.LastName, u.FirstName
      `);
    
    return result.recordset;
  }
}

module.exports = Faculty;