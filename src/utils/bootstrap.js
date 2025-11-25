const logger = require('./logger/app-logger');
const { connectDatabase, closeDatabase } = require('./database/db-connection');
const lowStockAlertJob = require('../jobs/inventory/low-stock-alert.job');
const orderReminderJob = require('../jobs/notification/order-reminder.job');

class ApplicationBootstrap {
  constructor() {
    this.isShuttingDown = false;
  }

  async initialize() {
    try {
      logger.info('🚀 Initializing University Bookstore Backend with SQL Server...');

      // Check environment variables first
      this.checkEnvironment();

      // Initialize database connection
      await this.initializeDatabase();

      // Create database tables if they don't exist
      await this.createTables();

      // Start background jobs
      this.startBackgroundJobs();

      // Initialize other services
      await this.initializeServices();

      logger.info('✅ Application initialization completed successfully');

    } catch (error) {
      logger.error('❌ Application initialization failed:', error.message);
      process.exit(1);
    }
  }

  checkEnvironment() {
    logger.info('🔍 Checking environment configuration...');
    
    const requiredEnvVars = [
      'NODE_ENV',
      'PORT', 
      'SQL_SERVER',
      'SQL_DATABASE',
      'SQL_USER', 
      'SQL_PASSWORD',
      'JWT_SECRET'
    ];

    const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
    
    if (missingVars.length > 0) {
      throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
    }

    logger.info('✅ Environment configuration check passed');
  }

  async initializeDatabase() {
    try {
      await connectDatabase();
      logger.info('✅ Database initialization completed');

    } catch (error) {
      logger.error('❌ Database initialization failed:', error);
      throw error;
    }
  }

  async createTables() {
    try {
      logger.info('🗃️ Creating database tables...');
      
      const { dbUtils } = require('./database/db-connection');
      
      // Execute SQL script to create tables
      const createTablesSQL = `
        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Users' AND xtype='U')
        CREATE TABLE Users (
            UserID INT IDENTITY(1,1) PRIMARY KEY,
            UniversityID NVARCHAR(50) UNIQUE NOT NULL,
            Email NVARCHAR(255) UNIQUE NOT NULL,
            PasswordHash NVARCHAR(255) NOT NULL,
            FirstName NVARCHAR(100) NOT NULL,
            LastName NVARCHAR(100) NOT NULL,
            Role NVARCHAR(20) NOT NULL CHECK (Role IN ('student', 'faculty', 'admin', 'staff')),
            Department NVARCHAR(100),
            Program NVARCHAR(100),
            Phone NVARCHAR(20),
            Avatar NVARCHAR(500),
            IsVerified BIT DEFAULT 0,
            IsActive BIT DEFAULT 1,
            LastLogin DATETIME,
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Students' AND xtype='U')
        CREATE TABLE Students (
            StudentID INT IDENTITY(1,1) PRIMARY KEY,
            UserID INT FOREIGN KEY REFERENCES Users(UserID),
            StudentCode NVARCHAR(50) UNIQUE NOT NULL,
            EnrollmentYear INT NOT NULL,
            ExpectedGraduation INT,
            CurrentGPA DECIMAL(3,2),
            FinancialAid BIT DEFAULT 0,
            AidType NVARCHAR(100),
            DiscountPercentage DECIMAL(5,2) DEFAULT 0
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Departments' AND xtype='U')
        CREATE TABLE Departments (
            DepartmentID INT IDENTITY(1,1) PRIMARY KEY,
            Name NVARCHAR(100) NOT NULL,
            Code NVARCHAR(20) UNIQUE NOT NULL,
            Description NVARCHAR(500),
            DeanName NVARCHAR(100),
            DeanEmail NVARCHAR(255),
            ContactPhone NVARCHAR(20),
            ContactEmail NVARCHAR(255),
            IsActive BIT DEFAULT 1,
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Categories' AND xtype='U')
        CREATE TABLE Categories (
            CategoryID INT IDENTITY(1,1) PRIMARY KEY,
            Name NVARCHAR(100) NOT NULL,
            Slug NVARCHAR(100) UNIQUE NOT NULL,
            Description NVARCHAR(500),
            ParentCategoryID INT FOREIGN KEY REFERENCES Categories(CategoryID),
            Image NVARCHAR(500),
            IsActive BIT DEFAULT 1,
            BookCount INT DEFAULT 0,
            IsFeatured BIT DEFAULT 0,
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Publishers' AND xtype='U')
        CREATE TABLE Publishers (
            PublisherID INT IDENTITY(1,1) PRIMARY KEY,
            Name NVARCHAR(255) NOT NULL,
            Website NVARCHAR(500),
            Email NVARCHAR(255),
            Phone NVARCHAR(20),
            Address NVARCHAR(500),
            ContactPerson NVARCHAR(100),
            IsActive BIT DEFAULT 1,
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Authors' AND xtype='U')
        CREATE TABLE Authors (
            AuthorID INT IDENTITY(1,1) PRIMARY KEY,
            Name NVARCHAR(255) NOT NULL,
            Bio NVARCHAR(MAX),
            Photo NVARCHAR(500),
            Website NVARCHAR(500),
            Email NVARCHAR(255),
            Nationality NVARCHAR(100),
            BirthDate DATE,
            IsActive BIT DEFAULT 1,
            BookCount INT DEFAULT 0,
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Books' AND xtype='U')
        CREATE TABLE Books (
            BookID INT IDENTITY(1,1) PRIMARY KEY,
            ISBN NVARCHAR(20) UNIQUE NOT NULL,
            Title NVARCHAR(500) NOT NULL,
            Subtitle NVARCHAR(500),
            Edition NVARCHAR(50) DEFAULT '1st',
            PublicationYear INT NOT NULL,
            Description NVARCHAR(MAX),
            CoverImage NVARCHAR(500),
            OriginalPrice DECIMAL(10,2) NOT NULL,
            DiscountedPrice DECIMAL(10,2),
            StudentDiscount DECIMAL(5,2) DEFAULT 0,
            Quantity INT NOT NULL DEFAULT 0,
            LowStockThreshold INT DEFAULT 10,
            ReorderQuantity INT DEFAULT 50,
            Pages INT,
            Format NVARCHAR(50) DEFAULT 'paperback',
            Language NVARCHAR(50) DEFAULT 'English',
            Weight DECIMAL(8,2),
            IsRequired BIT DEFAULT 0,
            RequirementLevel NVARCHAR(20) DEFAULT 'optional',
            Status NVARCHAR(20) DEFAULT 'active',
            TotalSales INT DEFAULT 0,
            AverageRating DECIMAL(3,2) DEFAULT 0,
            ReviewCount INT DEFAULT 0,
            LastRestocked DATETIME,
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='BookAuthors' AND xtype='U')
        CREATE TABLE BookAuthors (
            BookAuthorID INT IDENTITY(1,1) PRIMARY KEY,
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            AuthorID INT FOREIGN KEY REFERENCES Authors(AuthorID),
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='BookCategories' AND xtype='U')
        CREATE TABLE BookCategories (
            BookCategoryID INT IDENTITY(1,1) PRIMARY KEY,
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            CategoryID INT FOREIGN KEY REFERENCES Categories(CategoryID),
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Courses' AND xtype='U')
        CREATE TABLE Courses (
            CourseID INT IDENTITY(1,1) PRIMARY KEY,
            Code NVARCHAR(20) UNIQUE NOT NULL,
            Name NVARCHAR(255) NOT NULL,
            Description NVARCHAR(MAX),
            DepartmentID INT FOREIGN KEY REFERENCES Departments(DepartmentID),
            Credits INT NOT NULL,
            Level NVARCHAR(20) DEFAULT 'undergraduate',
            Semester NVARCHAR(20) NOT NULL,
            Year INT NOT NULL,
            ProfessorName NVARCHAR(100) NOT NULL,
            ProfessorEmail NVARCHAR(255),
            ProfessorOffice NVARCHAR(100),
            CurrentEnrollment INT DEFAULT 0,
            Capacity INT DEFAULT 30,
            ScheduleDays NVARCHAR(100),
            ScheduleTime NVARCHAR(50),
            Location NVARCHAR(100),
            IsActive BIT DEFAULT 1,
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='CourseBooks' AND xtype='U')
        CREATE TABLE CourseBooks (
            CourseBookID INT IDENTITY(1,1) PRIMARY KEY,
            CourseID INT FOREIGN KEY REFERENCES Courses(CourseID),
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            RequirementType NVARCHAR(20) DEFAULT 'required',
            Notes NVARCHAR(500),
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Carts' AND xtype='U')
        CREATE TABLE Carts (
            CartID INT IDENTITY(1,1) PRIMARY KEY,
            UserID INT FOREIGN KEY REFERENCES Users(UserID),
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='CartItems' AND xtype='U')
        CREATE TABLE CartItems (
            CartItemID INT IDENTITY(1,1) PRIMARY KEY,
            CartID INT FOREIGN KEY REFERENCES Carts(CartID),
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            Quantity INT NOT NULL DEFAULT 1,
            Price DECIMAL(10,2) NOT NULL,
            StudentPrice DECIMAL(10,2),
            AddedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Orders' AND xtype='U')
        CREATE TABLE Orders (
            OrderID INT IDENTITY(1,1) PRIMARY KEY,
            OrderNumber NVARCHAR(50) UNIQUE NOT NULL,
            UserID INT FOREIGN KEY REFERENCES Users(UserID),
            Subtotal DECIMAL(10,2) NOT NULL,
            Discount DECIMAL(10,2) DEFAULT 0,
            Tax DECIMAL(10,2) DEFAULT 0,
            Shipping DECIMAL(10,2) DEFAULT 0,
            GrandTotal DECIMAL(10,2) NOT NULL,
            PaymentMethod NVARCHAR(50) NOT NULL,
            PaymentStatus NVARCHAR(20) DEFAULT 'pending',
            TransactionID NVARCHAR(100),
            PaidAt DATETIME,
            ShippingAddress NVARCHAR(500),
            ShippingMethod NVARCHAR(50) DEFAULT 'pickup',
            ShippingStatus NVARCHAR(20) DEFAULT 'pending',
            TrackingNumber NVARCHAR(100),
            ShippedAt DATETIME,
            DeliveredAt DATETIME,
            OrderStatus NVARCHAR(20) DEFAULT 'pending',
            CustomerNotes NVARCHAR(1000),
            InternalNotes NVARCHAR(1000),
            IPAddress NVARCHAR(45),
            UserAgent NVARCHAR(500),
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='OrderItems' AND xtype='U')
        CREATE TABLE OrderItems (
            OrderItemID INT IDENTITY(1,1) PRIMARY KEY,
            OrderID INT FOREIGN KEY REFERENCES Orders(OrderID),
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            Quantity INT NOT NULL,
            Price DECIMAL(10,2) NOT NULL,
            StudentPrice DECIMAL(10,2),
            CreatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Reviews' AND xtype='U')
        CREATE TABLE Reviews (
            ReviewID INT IDENTITY(1,1) PRIMARY KEY,
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            UserID INT FOREIGN KEY REFERENCES Users(UserID),
            Rating INT NOT NULL CHECK (Rating >= 1 AND Rating <= 5),
            Title NVARCHAR(100),
            Comment NVARCHAR(1000),
            IsVerifiedPurchase BIT DEFAULT 0,
            HelpfulVotes INT DEFAULT 0,
            IsApproved BIT DEFAULT 1,
            ApprovedBy INT FOREIGN KEY REFERENCES Users(UserID),
            ApprovedAt DATETIME,
            ReportCount INT DEFAULT 0,
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE(),
            UNIQUE(BookID, UserID)
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Discounts' AND xtype='U')
        CREATE TABLE Discounts (
            DiscountID INT IDENTITY(1,1) PRIMARY KEY,
            Code NVARCHAR(50) UNIQUE NOT NULL,
            Name NVARCHAR(255) NOT NULL,
            Description NVARCHAR(500),
            Type NVARCHAR(20) NOT NULL CHECK (Type IN ('percentage', 'fixed')),
            DiscountValue DECIMAL(10,2) NOT NULL,
            MinOrderAmount DECIMAL(10,2),
            MaxDiscountAmount DECIMAL(10,2),
            StartDate DATETIME NOT NULL,
            EndDate DATETIME NOT NULL,
            UsageLimit INT,
            UsedCount INT DEFAULT 0,
            IsActive BIT DEFAULT 1,
            CreatedBy INT FOREIGN KEY REFERENCES Users(UserID),
            CreatedAt DATETIME DEFAULT GETDATE(),
            UpdatedAt DATETIME DEFAULT GETDATE()
        );

        IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='InventoryAlerts' AND xtype='U')
        CREATE TABLE InventoryAlerts (
            AlertID INT IDENTITY(1,1) PRIMARY KEY,
            BookID INT FOREIGN KEY REFERENCES Books(BookID),
            AlertType NVARCHAR(50) NOT NULL,
            Severity NVARCHAR(20) NOT NULL,
            Message NVARCHAR(500) NOT NULL,
            OldQuantity INT,
            NewQuantity INT,
            Threshold INT,
            IsResolved BIT DEFAULT 0,
            ResolvedAt DATETIME,
            ResolvedBy INT FOREIGN KEY REFERENCES Users(UserID),
            ResolutionNotes NVARCHAR(500),
            NotifiedAt DATETIME,
            CreatedAt DATETIME DEFAULT GETDATE()
        );
      `;

      await dbUtils.executeQuery(createTablesSQL);
      logger.info('✅ Database tables created successfully');

    } catch (error) {
      logger.error('❌ Error creating database tables:', error.message);
      // Don't throw error here as tables might already exist
    }
  }

  startBackgroundJobs() {
    if (process.env.NODE_ENV === 'production' || process.env.ENABLE_JOBS === 'true') {
      lowStockAlertJob.start();
      orderReminderJob.start();
      logger.info('✅ Background jobs started');
    } else {
      logger.info('⏸️  Background jobs disabled in development mode');
    }
  }

  async initializeServices() {
    logger.info('🛠️  Initializing services...');
    logger.info('✅ Service initialization completed');
  }

  async gracefulShutdown() {
    if (this.isShuttingDown) return;
    
    this.isShuttingDown = true;
    logger.info('🛑 Initiating graceful shutdown...');

    try {
      // Stop background jobs
      lowStockAlertJob.stop();
      orderReminderJob.stop();
      logger.info('✅ Background jobs stopped');

      // Close database connection
      await closeDatabase();
      logger.info('✅ Database connection closed');

      logger.info('🎯 Graceful shutdown completed');
      process.exit(0);

    } catch (error) {
      logger.error('❌ Error during graceful shutdown:', error);
      process.exit(1);
    }
  }

  setupErrorHandlers() {
    process.on('uncaughtException', (error) => {
      logger.error('💥 UNCAUGHT EXCEPTION! Shutting down...', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('💥 UNHANDLED REJECTION! Shutting down...', reason);
      process.exit(1);
    });

    process.on('SIGTERM', () => {
      logger.info('👋 SIGTERM RECEIVED. Shutting down gracefully');
      this.gracefulShutdown();
    });

    process.on('SIGINT', () => {
      logger.info('👋 SIGINT RECEIVED. Shutting down gracefully');
      this.gracefulShutdown();
    });
  }
}

module.exports = new ApplicationBootstrap();