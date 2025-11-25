const sql = require('../config/database/sqlserver.config');
const { DataTypes } = require('sequelize');

// User Model
const User = sql.define('User', {
  UserID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  UniversityID: { type: DataTypes.INTEGER, allowNull: false },
  UserCode: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  Email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  PasswordHash: { type: DataTypes.STRING(255), allowNull: false },
  FirstName: { type: DataTypes.STRING(100), allowNull: false },
  LastName: { type: DataTypes.STRING(100), allowNull: false },
  UserType: { type: DataTypes.STRING(20), allowNull: false }
}, {
  tableName: 'Users',
  timestamps: true,
  createdAt: 'CreatedAt',
  updatedAt: 'UpdatedAt'
});

// Book Model
const Book = sql.define('Book', {
  BookID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  ISBN13: { type: DataTypes.STRING(13), unique: true },
  Title: { type: DataTypes.STRING(500), allowNull: false },
  Edition: { type: DataTypes.INTEGER, defaultValue: 1 },
  PublicationYear: { type: DataTypes.INTEGER },
  Price: { type: DataTypes.DECIMAL(10,2) },
  StockQuantity: { type: DataTypes.INTEGER, defaultValue: 0 },
  CoverImageURL: { type: DataTypes.STRING(500) },
  Description: { type: DataTypes.TEXT }
}, {
  tableName: 'Books',
  timestamps: true,
  createdAt: 'CreatedAt',
  updatedAt: 'UpdatedAt'
});

// Category Model
const Category = sql.define('Category', {
  CategoryID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  CategoryName: { type: DataTypes.STRING(255), allowNull: false },
  Description: { type: DataTypes.TEXT }
}, {
  tableName: 'Categories',
  timestamps: true
});

module.exports = { User, Book, Category, sql };