const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('../../src/models/User');
const Book = require('../../src/models/Book');
const Category = require('../../src/models/Category');
const Author = require('../../src/models/Author');
const Publisher = require('../../src/models/Publisher');
const Course = require('../../src/models/Course');
const Department = require('../../src/models/Department');
const logger = require('../../src/utils/logger/app-logger');

class DatabaseSeeder {
  constructor() {
    this.departments = [];
    this.categories = [];
    this.authors = [];
    this.publishers = [];
    this.courses = [];
  }

  async connect() {
    try {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/university-bookstore');
      logger.info('Connected to MongoDB for seeding');
    } catch (error) {
      logger.error('Database connection failed:', error);
      process.exit(1);
    }
  }

  async clearDatabase() {
    logger.info('Clearing existing data...');
    
    await User.deleteMany({});
    await Book.deleteMany({});
    await Category.deleteMany({});
    await Author.deleteMany({});
    await Publisher.deleteMany({});
    await Course.deleteMany({});
    await Department.deleteMany({});
    
    logger.info('Database cleared');
  }

  async seedDepartments() {
    const departments = [
      { name: 'Computer Science', code: 'CS', description: 'Computer Science Department' },
      { name: 'Mathematics', code: 'MATH', description: 'Mathematics Department' },
      { name: 'Physics', code: 'PHYS', description: 'Physics Department' },
      { name: 'Engineering', code: 'ENG', description: 'Engineering Department' },
      { name: 'Business', code: 'BUS', description: 'Business Department' }
    ];

    this.departments = await Department.insertMany(departments);
    logger.info(`Created ${this.departments.length} departments`);
  }

  async seedCategories() {
    const categories = [
      { name: 'Computer Science', slug: 'computer-science', description: 'Computer Science and Programming' },
      { name: 'Mathematics', slug: 'mathematics', description: 'Mathematics and Statistics' },
      { name: 'Science', slug: 'science', description: 'Science and Technology' },
      { name: 'Engineering', slug: 'engineering', description: 'Engineering and Technology' },
      { name: 'Business', slug: 'business', description: 'Business and Management' },
      { name: 'Textbooks', slug: 'textbooks', description: 'Academic Textbooks' },
      { name: 'Reference', slug: 'reference', description: 'Reference Materials' }
    ];

    this.categories = await Category.insertMany(categories);
    logger.info(`Created ${this.categories.length} categories`);
  }

  async seedPublishers() {
    const publishers = [
      { name: 'Pearson Education', website: 'https://pearson.com' },
      { name: 'McGraw-Hill', website: 'https://mheducation.com' },
      { name: 'Springer', website: 'https://springer.com' },
      { name: 'Wiley', website: 'https://wiley.com' },
      { name: 'Cambridge University Press', website: 'https://cambridge.org' }
    ];

    this.publishers = await Publisher.insertMany(publishers);
    logger.info(`Created ${this.publishers.length} publishers`);
  }

  async seedAuthors() {
    const authors = [
      { name: 'Robert C. Martin', bio: 'Software engineer and author, known for Clean Code' },
      { name: 'Thomas H. Cormen', bio: 'Computer science professor and author' },
      { name: 'Charles E. Leiserson', bio: 'Computer science professor at MIT' },
      { name: 'Ronald L. Rivest', bio: 'Cryptographer and computer scientist' },
      { name: 'Clifford Stein', bio: 'Computer science professor at Columbia University' },
      { name: 'Stephen Hawking', bio: 'Theoretical physicist and cosmologist' },
      { name: 'Richard P. Feynman', bio: 'Theoretical physicist and Nobel laureate' }
    ];

    this.authors = await Author.insertMany(authors);
    logger.info(`Created ${this.authors.length} authors`);
  }

  async seedCourses() {
    const courses = [
      {
        code: 'CS101',
        name: 'Introduction to Computer Science',
        department: this.departments[0]._id,
        credits: 3,
        level: 'undergraduate',
        semester: 'fall',
        year: 2024,
        professor: { name: 'Dr. Smith', email: 'smith@university.edu' },
        enrollment: { current: 45, capacity: 50 }
      },
      {
        code: 'MATH201',
        name: 'Calculus I',
        department: this.departments[1]._id,
        credits: 4,
        level: 'undergraduate',
        semester: 'fall',
        year: 2024,
        professor: { name: 'Dr. Johnson', email: 'johnson@university.edu' },
        enrollment: { current: 35, capacity: 40 }
      },
      {
        code: 'PHYS101',
        name: 'Physics for Scientists',
        department: this.departments[2]._id,
        credits: 4,
        level: 'undergraduate',
        semester: 'fall',
        year: 2024,
        professor: { name: 'Dr. Brown', email: 'brown@university.edu' },
        enrollment: { current: 30, capacity: 35 }
      }
    ];

    this.courses = await Course.insertMany(courses);
    logger.info(`Created ${this.courses.length} courses`);
  }

  async seedBooks() {
    const books = [
      {
        isbn: '978-0132350884',
        title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
        subtitle: 'A Handbook of Agile Software Craftsmanship',
        authors: [this.authors[0]._id],
        publisher: this.publishers[0]._id,
        edition: '1st',
        publicationYear: 2008,
        categories: [this.categories[0]._id],
        courses: [this.courses[0]._id],
        description: 'Even bad code can function. But if code isn\'t clean, it can bring a development organization to its knees.',
        coverImage: null,
        price: {
          original: 49.99,
          discounted: 44.99,
          studentDiscount: 15
        },
        inventory: {
          quantity: 25,
          lowStockThreshold: 5,
          reorderQuantity: 20
        },
        specifications: {
          pages: 464,
          format: 'paperback',
          language: 'English',
          weight: 680,
          dimensions: { height: 23.5, width: 17.8, depth: 2.5 }
        },
        academicInfo: {
          isRequired: true,
          requirementLevel: 'required',
          adoptionYears: [2023, 2024]
        }
      },
      {
        isbn: '978-0262033848',
        title: 'Introduction to Algorithms',
        authors: [this.authors[1]._id, this.authors[2]._id, this.authors[3]._id, this.authors[4]._id],
        publisher: this.publishers[2]._id,
        edition: '3rd',
        publicationYear: 2009,
        categories: [this.categories[0]._id, this.categories[1]._id],
        courses: [this.courses[0]._id],
        description: 'The latest edition of the essential text and professional reference, with substantial new material on such topics as vEB trees, multithreaded algorithms, dynamic programming, and edge-based flow.',
        price: {
          original: 89.99,
          studentDiscount: 10
        },
        inventory: {
          quantity: 18,
          lowStockThreshold: 5,
          reorderQuantity: 25
        },
        specifications: {
          pages: 1312,
          format: 'hardcover',
          language: 'English'
        },
        academicInfo: {
          isRequired: true,
          requirementLevel: 'required'
        }
      },
      {
        isbn: '978-0553380163',
        title: 'A Brief History of Time',
        authors: [this.authors[5]._id],
        publisher: this.publishers[4]._id,
        edition: '10th',
        publicationYear: 1998,
        categories: [this.categories[2]._id],
        courses: [this.courses[2]._id],
        description: 'A landmark volume in science writing by one of the great minds of our time, Stephen Hawking\'s book explores such profound questions as: How did the universe begin—and what made its start possible?',
        price: {
          original: 18.99,
          discounted: 16.99,
          studentDiscount: 20
        },
        inventory: {
          quantity: 32,
          lowStockThreshold: 10,
          reorderQuantity: 30
        },
        specifications: {
          pages: 212,
          format: 'paperback',
          language: 'English'
        },
        academicInfo: {
          isRequired: false,
          requirementLevel: 'recommended'
        }
      }
    ];

    await Book.insertMany(books);
    logger.info(`Created ${books.length} books`);
  }

  async seedUsers() {
    const users = [
      {
        universityId: 'ADM001',
        email: 'admin@university.edu',
        password: await bcrypt.hash('admin123', 12),
        firstName: 'System',
        lastName: 'Administrator',
        role: 'admin',
        department: 'Administration',
        isVerified: true
      },
      {
        universityId: 'STU2024001',
        email: 'student1@university.edu',
        password: await bcrypt.hash('student123', 12),
        firstName: 'John',
        lastName: 'Doe',
        role: 'student',
        department: 'Computer Science',
        program: 'BSc Computer Science',
        semester: 'Fall 2024',
        isVerified: true
      },
      {
        universityId: 'STU2024002',
        email: 'student2@university.edu',
        password: await bcrypt.hash('student123', 12),
        firstName: 'Jane',
        lastName: 'Smith',
        role: 'student',
        department: 'Mathematics',
        program: 'BSc Mathematics',
        semester: 'Fall 2024',
        isVerified: true
      },
      {
        universityId: 'FAC001',
        email: 'professor@university.edu',
        password: await bcrypt.hash('faculty123', 12),
        firstName: 'Robert',
        lastName: 'Johnson',
        role: 'faculty',
        department: 'Computer Science',
        isVerified: true
      }
    ];

    await User.insertMany(users);
    logger.info(`Created ${users.length} users`);
  }

  async seedAll() {
    try {
      await this.connect();
      await this.clearDatabase();
      
      await this.seedDepartments();
      await this.seedCategories();
      await this.seedPublishers();
      await this.seedAuthors();
      await this.seedCourses();
      await this.seedBooks();
      await this.seedUsers();
      
      logger.info('✅ Database seeding completed successfully!');
      
    } catch (error) {
      logger.error('❌ Database seeding failed:', error);
      throw error;
    } finally {
      await mongoose.connection.close();
    }
  }
}

// Run seeder if called directly
if (require.main === module) {
  const seeder = new DatabaseSeeder();
  seeder.seedAll().catch(console.error);
}

module.exports = DatabaseSeeder;