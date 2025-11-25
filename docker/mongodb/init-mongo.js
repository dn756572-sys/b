// MongoDB initialization script
db = db.getSiblingDB('university-bookstore');

// Create application user
db.createUser({
  user: 'bookstore',
  pwd: 'bookstore123',
  roles: [
    {
      role: 'readWrite',
      db: 'university-bookstore'
    }
  ]
});

// Create indexes for better performance
db.books.createIndex({ isbn: 1 }, { unique: true });
db.books.createIndex({ title: 'text', description: 'text' });
db.books.createIndex({ categories: 1 });
db.books.createIndex({ courses: 1 });
db.books.createIndex({ status: 1 });

db.users.createIndex({ universityId: 1 }, { unique: true });
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ role: 1 });

db.orders.createIndex({ orderNumber: 1 }, { unique: true });
db.orders.createIndex({ user: 1 });
db.orders.createIndex({ status: 1 });
db.orders.createIndex({ createdAt: -1 });

db.courses.createIndex({ code: 1 }, { unique: true });
db.courses.createIndex({ department: 1 });

print('MongoDB initialization completed');