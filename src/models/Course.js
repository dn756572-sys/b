const sql = require('../config/database/sqlserver.config');

class Course {
  static async create(courseData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('DepartmentID', sql.Int, courseData.DepartmentID)
      .input('CourseCode', sql.VarChar(20), courseData.CourseCode)
      .input('CourseName', sql.NVarChar(255), courseData.CourseName)
      .input('Credits', sql.Int, courseData.Credits)
      .input('Semester', sql.Int, courseData.Semester)
      .input('AcademicYear', sql.Int, courseData.AcademicYear)
      .input('Description', sql.NVarChar(1000), courseData.Description)
      .query(`
        INSERT INTO Courses (DepartmentID, CourseCode, CourseName, Credits, Semester, AcademicYear, Description)
        OUTPUT INSERTED.*
        VALUES (@DepartmentID, @CourseCode, @CourseName, @Credits, @Semester, @AcademicYear, @Description)
      `);
    
    return result.recordset[0];
  }

  static async findById(courseId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('CourseID', sql.Int, courseId)
      .query(`
        SELECT 
          c.*,
          d.DepartmentName,
          d.DepartmentCode,
          u.UniversityName
        FROM Courses c
        INNER JOIN Departments d ON c.DepartmentID = d.DepartmentID
        INNER JOIN Universities u ON d.UniversityID = u.UniversityID
        WHERE c.CourseID = @CourseID AND c.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async findByCode(courseCode, departmentId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('CourseCode', sql.VarChar(20), courseCode)
      .input('DepartmentID', sql.Int, departmentId)
      .query(`
        SELECT * FROM Courses 
        WHERE CourseCode = @CourseCode 
          AND DepartmentID = @DepartmentID
          AND IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async getRequiredBooks(courseId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('CourseID', sql.Int, courseId)
      .query(`
        SELECT 
          cb.*,
          b.Title,
          b.ISBN13,
          b.CoverImageURL,
          bv.Price,
          bv.VariantType,
          bv.StockQuantity,
          f.FirstName + ' ' + f.LastName as RecommendedBy
        FROM CourseBooks cb
        INNER JOIN Books b ON cb.BookID = b.BookID
        INNER JOIN BookVariants bv ON b.BookID = bv.BookID AND bv.VariantType = 'New'
        LEFT JOIN Faculty f ON cb.RecommendedByFacultyID = f.FacultyID
        WHERE cb.CourseID = @CourseID 
          AND cb.IsActive = 1
          AND b.IsActive = 1
        ORDER BY 
          CASE cb.BookType
            WHEN 'Required' THEN 1
            WHEN 'Recommended' THEN 2
            WHEN 'Reference' THEN 3
            ELSE 4
          END,
          b.Title
      `);
    
    return result.recordset;
  }

  static async addRequiredBook(courseId, bookData) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('CourseID', sql.Int, courseId)
      .input('BookID', sql.Int, bookData.BookID)
      .input('BookType', sql.VarChar(20), bookData.BookType || 'Required')
      .input('Semester', sql.Int, bookData.Semester)
      .input('AcademicYear', sql.Int, bookData.AcademicYear)
      .input('RecommendedByFacultyID', sql.Int, bookData.RecommendedByFacultyID)
      .query(`
        INSERT INTO CourseBooks (CourseID, BookID, BookType, Semester, AcademicYear, RecommendedByFacultyID)
        OUTPUT INSERTED.*
        VALUES (@CourseID, @BookID, @BookType, @Semester, @AcademicYear, @RecommendedByFacultyID)
      `);
    
    return result.recordset[0];
  }

  static async getCoursesByDepartment(departmentId, semester = null, academicYear = null) {
    const pool = await sql;
    
    let query = `
      SELECT 
        c.*,
        d.DepartmentName,
        (SELECT COUNT(*) FROM StudentCourses sc WHERE sc.CourseID = c.CourseID) as EnrollmentCount
      FROM Courses c
      INNER JOIN Departments d ON c.DepartmentID = d.DepartmentID
      WHERE c.DepartmentID = @DepartmentID 
        AND c.IsActive = 1
    `;
    
    const request = pool.request()
      .input('DepartmentID', sql.Int, departmentId);
    
    if (semester) {
      query += ` AND c.Semester = @Semester`;
      request.input('Semester', sql.Int, semester);
    }
    
    if (academicYear) {
      query += ` AND c.AcademicYear = @AcademicYear`;
      request.input('AcademicYear', sql.Int, academicYear);
    }
    
    query += ` ORDER BY c.CourseCode`;
    
    const result = await request.query(query);
    return result.recordset;
  }
}

module.exports = Course;