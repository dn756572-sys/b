const sql = require('../config/database/sqlserver.config');

class Student {
  static async create(studentData) {
    const pool = await sql;
    const transaction = new sql.Transaction(pool);
    
    try {
      await transaction.begin();
      
      // First create user
      const userRequest = new sql.Request(transaction);
      userRequest.input('UniversityID', sql.Int, studentData.UniversityID);
      userRequest.input('UserCode', sql.VarChar(50), studentData.EnrollmentNumber);
      userRequest.input('Email', sql.VarChar(255), studentData.Email);
      userRequest.input('PasswordHash', sql.VarChar(255), studentData.PasswordHash);
      userRequest.input('FirstName', sql.NVarChar(100), studentData.FirstName);
      userRequest.input('LastName', sql.NVarChar(100), studentData.LastName);
      userRequest.input('Phone', sql.VarChar(20), studentData.Phone);
      userRequest.input('DateOfBirth', sql.Date, studentData.DateOfBirth);
      userRequest.input('Gender', sql.Char(1), studentData.Gender);
      userRequest.input('UserType', sql.VarChar(20), 'Student');
      
      const userResult = await userRequest.query(`
        INSERT INTO Users (UniversityID, UserCode, Email, PasswordHash, FirstName, LastName, Phone, DateOfBirth, Gender, UserType)
        OUTPUT INSERTED.*
        VALUES (@UniversityID, @UserCode, @Email, @PasswordHash, @FirstName, @LastName, @Phone, @DateOfBirth, @Gender, @UserType)
      `);
      
      const user = userResult.recordset[0];
      
      // Then create student record
      const studentRequest = new sql.Request(transaction);
      studentRequest.input('StudentID', sql.Int, user.UserID);
      studentRequest.input('ProgramID', sql.Int, studentData.ProgramID);
      studentRequest.input('EnrollmentNumber', sql.VarChar(50), studentData.EnrollmentNumber);
      studentRequest.input('EnrollmentYear', sql.Int, studentData.EnrollmentYear);
      studentRequest.input('CurrentSemester', sql.Int, studentData.CurrentSemester || 1);
      studentRequest.input('ExpectedGraduationYear', sql.Int, studentData.ExpectedGraduationYear);
      
      const studentResult = await studentRequest.query(`
        INSERT INTO Students (StudentID, ProgramID, EnrollmentNumber, EnrollmentYear, CurrentSemester, ExpectedGraduationYear)
        OUTPUT INSERTED.*
        VALUES (@StudentID, @ProgramID, @EnrollmentNumber, @EnrollmentYear, @CurrentSemester, @ExpectedGraduationYear)
      `);
      
      await transaction.commit();
      
      return {
        ...user,
        ...studentResult.recordset[0]
      };
      
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async findById(studentId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('StudentID', sql.Int, studentId)
      .query(`
        SELECT 
          u.*,
          s.*,
          p.ProgramName,
          p.ProgramCode,
          d.DepartmentName,
          d.DepartmentCode,
          un.UniversityName
        FROM Users u
        INNER JOIN Students s ON u.UserID = s.StudentID
        INNER JOIN AcademicPrograms p ON s.ProgramID = p.ProgramID
        INNER JOIN Departments d ON p.DepartmentID = d.DepartmentID
        INNER JOIN Universities un ON d.UniversityID = un.UniversityID
        WHERE u.UserID = @StudentID AND u.IsActive = 1
      `);
    
    return result.recordset[0];
  }

  static async getEnrolledCourses(studentId, semester = null, academicYear = null) {
    const pool = await sql;
    
    let query = `
      SELECT 
        sc.*,
        c.CourseCode,
        c.CourseName,
        c.Credits,
        c.Semester,
        c.AcademicYear,
        d.DepartmentName,
        f.FirstName + ' ' + f.LastName as ProfessorName
      FROM StudentCourses sc
      INNER JOIN Courses c ON sc.CourseID = c.CourseID
      INNER JOIN Departments d ON c.DepartmentID = d.DepartmentID
      LEFT JOIN Faculty f ON c.ProfessorID = f.FacultyID
      WHERE sc.StudentID = @StudentID
        AND sc.Status = 'Enrolled'
    `;
    
    const request = pool.request()
      .input('StudentID', sql.Int, studentId);
    
    if (semester) {
      query += ` AND c.Semester = @Semester`;
      request.input('Semester', sql.Int, semester);
    }
    
    if (academicYear) {
      query += ` AND c.AcademicYear = @AcademicYear`;
      request.input('AcademicYear', sql.Int, academicYear);
    }
    
    query += ` ORDER BY c.AcademicYear DESC, c.Semester DESC, c.CourseCode`;
    
    const result = await request.query(query);
    return result.recordset;
  }

  static async getAcademicPerformance(studentId) {
    const pool = await sql;
    
    const result = await pool.request()
      .input('StudentID', sql.Int, studentId)
      .query(`
        SELECT 
          COUNT(*) as TotalCourses,
          COUNT(CASE WHEN sc.Grade IS NOT NULL THEN 1 END) as GradedCourses,
          AVG(CASE 
            WHEN sc.Grade = 'A' THEN 4.0
            WHEN sc.Grade = 'B+' THEN 3.5
            WHEN sc.Grade = 'B' THEN 3.0
            WHEN sc.Grade = 'C+' THEN 2.5
            WHEN sc.Grade = 'C' THEN 2.0
            WHEN sc.Grade = 'D+' THEN 1.5
            WHEN sc.Grade = 'D' THEN 1.0
            WHEN sc.Grade = 'F' THEN 0.0
            ELSE NULL
          END) as CGPA,
          COUNT(CASE WHEN sc.Grade IN ('A', 'B+', 'B') THEN 1 END) as GoodGrades,
          COUNT(CASE WHEN sc.Grade IN ('D+', 'D', 'F') THEN 1 END) as PoorGrades
        FROM StudentCourses sc
        WHERE sc.StudentID = @StudentID
          AND sc.Status = 'Completed'
      `);
    
    return result.recordset[0];
  }

  static async updateCGPA(studentId) {
    const pool = await sql;
    const performance = await this.getAcademicPerformance(studentId);
    
    await pool.request()
      .input('StudentID', sql.Int, studentId)
      .input('CGPA', sql.Decimal(3,2), performance.CGPA || 0)
      .query(`
        UPDATE Students 
        SET CGPA = @CGPA, UpdatedAt = GETDATE()
        WHERE StudentID = @StudentID
      `);
    
    return performance.CGPA;
  }
}

module.exports = Student;