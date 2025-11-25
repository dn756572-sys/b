const { dbUtils, sql, getPool } = require('../config/database/sqlserver.config');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger/app-logger');

class User {
  static async create(userData) {
    try {
      const pool = await getPool();
      const hashedPassword = await bcrypt.hash(userData.PasswordHash, 12);
      
      const result = await pool.request()
        .input('UniversityID', sql.Int, userData.UniversityID)
        .input('UserCode', sql.VarChar(50), userData.UserCode)
        .input('Email', sql.VarChar(255), userData.Email)
        .input('PasswordHash', sql.VarChar(255), hashedPassword)
        .input('FirstName', sql.NVarChar(100), userData.FirstName)
        .input('LastName', sql.NVarChar(100), userData.LastName)
        .input('Phone', sql.VarChar(20), userData.Phone || null)
        .input('DateOfBirth', sql.Date, userData.DateOfBirth || null)
        .input('Gender', sql.Char(1), userData.Gender || null)
        .input('AvatarURL', sql.VarChar(500), userData.AvatarURL || null)
        .input('UserType', sql.VarChar(20), userData.UserType)
        .query(`
          INSERT INTO Users (
            UniversityID, UserCode, Email, PasswordHash, FirstName, LastName,
            Phone, DateOfBirth, Gender, AvatarURL, UserType
          )
          OUTPUT INSERTED.*
          VALUES (
            @UniversityID, @UserCode, @Email, @PasswordHash, @FirstName, @LastName,
            @Phone, @DateOfBirth, @Gender, @AvatarURL, @UserType
          )
        `);
      
      logger.info(`User created successfully: ${userData.Email}`);
      return result.recordset[0];
    } catch (error) {
      logger.error('Error creating user:', error);
      throw error;
    }
  }

  static async findByEmail(email) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('Email', sql.VarChar(255), email)
        .query(`
          SELECT 
            u.*,
            uni.UniversityName,
            CASE 
              WHEN s.StudentID IS NOT NULL THEN 'Student'
              WHEN f.FacultyID IS NOT NULL THEN 'Faculty'
              WHEN u.UserType = 'Admin' THEN 'Admin'
              ELSE u.UserType 
            END as Role,
            s.StudentID, s.EnrollmentNumber, s.ProgramID, s.CurrentSemester,
            f.FacultyID, f.EmployeeID, f.DepartmentID, f.Designation
          FROM Users u
          LEFT JOIN Universities uni ON u.UniversityID = uni.UniversityID
          LEFT JOIN Students s ON u.UserID = s.StudentID
          LEFT JOIN Faculty f ON u.UserID = f.FacultyID
          WHERE u.Email = @Email AND u.IsActive = 1
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error finding user by email:', error);
      throw error;
    }
  }

  static async findById(userId) {
    try {
      const pool = await getPool();
      const result = await pool.request()
        .input('UserID', sql.Int, userId)
        .query(`
          SELECT 
            u.*,
            uni.UniversityName,
            CASE 
              WHEN s.StudentID IS NOT NULL THEN 'Student'
              WHEN f.FacultyID IS NOT NULL THEN 'Faculty'
              WHEN u.UserType = 'Admin' THEN 'Admin'
              ELSE u.UserType 
            END as Role,
            s.StudentID, s.EnrollmentNumber, s.ProgramID, s.CurrentSemester, s.CGPA,
            f.FacultyID, f.EmployeeID, f.DepartmentID, f.Designation, f.OfficeRoom
          FROM Users u
          LEFT JOIN Universities uni ON u.UniversityID = uni.UniversityID
          LEFT JOIN Students s ON u.UserID = s.StudentID
          LEFT JOIN Faculty f ON u.UserID = f.FacultyID
          WHERE u.UserID = @UserID AND u.IsActive = 1
        `);
      
      return result.recordset[0];
    } catch (error) {
      logger.error('Error finding user by ID:', error);
      throw error;
    }
  }

  static async updateLastLogin(userId) {
    try {
      const pool = await getPool();
      await pool.request()
        .input('UserID', sql.Int, userId)
        .query('UPDATE Users SET LastLogin = GETDATE() WHERE UserID = @UserID');
      
      return true;
    } catch (error) {
      logger.error('Error updating last login:', error);
      throw error;
    }
  }

  static async updateProfile(userId, updateData) {
    try {
      const pool = await getPool();
      const request = pool.request();
      
      request.input('UserID', sql.Int, userId);
      
      let updateFields = [];
      if (updateData.FirstName) {
        updateFields.push('FirstName = @FirstName');
        request.input('FirstName', sql.NVarChar(100), updateData.FirstName);
      }
      if (updateData.LastName) {
        updateFields.push('LastName = @LastName');
        request.input('LastName', sql.NVarChar(100), updateData.LastName);
      }
      if (updateData.Phone) {
        updateFields.push('Phone = @Phone');
        request.input('Phone', sql.VarChar(20), updateData.Phone);
      }
      if (updateData.DateOfBirth) {
        updateFields.push('DateOfBirth = @DateOfBirth');
        request.input('DateOfBirth', sql.Date, updateData.DateOfBirth);
      }
      if (updateData.AvatarURL) {
        updateFields.push('AvatarURL = @AvatarURL');
        request.input('AvatarURL', sql.VarChar(500), updateData.AvatarURL);
      }
      
      if (updateFields.length === 0) {
        throw new Error('No fields to update');
      }
      
      updateFields.push('UpdatedAt = GETDATE()');
      
      const query = `
        UPDATE Users 
        SET ${updateFields.join(', ')}
        OUTPUT INSERTED.*
        WHERE UserID = @UserID
      `;
      
      const result = await request.query(query);
      return result.recordset[0];
    } catch (error) {
      logger.error('Error updating user profile:', error);
      throw error;
    }
  }

  static async comparePassword(plainPassword, hashedPassword) {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  static generateAuthToken(user) {
    return jwt.sign(
      { 
        id: user.UserID, 
        email: user.Email,
        role: user.Role || user.UserType,
        universityId: user.UniversityID
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );
  }

  static async getUsersByType(userType, page = 1, limit = 10) {
    try {
      const pool = await getPool();
      const { offset } = dbUtils.mapPagination(page, limit);
      
      const result = await pool.request()
        .input('UserType', sql.VarChar(20), userType)
        .input('Offset', sql.Int, offset)
        .input('Limit', sql.Int, limit)
        .query(`
          SELECT 
            u.*,
            uni.UniversityName
          FROM Users u
          LEFT JOIN Universities uni ON u.UniversityID = uni.UniversityID
          WHERE u.UserType = @UserType AND u.IsActive = 1
          ORDER BY u.CreatedAt DESC
          OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
        `);
      
      return result.recordset;
    } catch (error) {
      logger.error('Error getting users by type:', error);
      throw error;
    }
  }
}

module.exports = User;