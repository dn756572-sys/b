const { Book, Category } = require('../../models');
const { Op } = require('sequelize');

class BookService {
  async getAllBooks(filters = {}) {
    try {
      const whereClause = {};
      
      if (filters.category) {
        whereClause.CategoryID = filters.category;
      }
      
      if (filters.search) {
        whereClause.Title = { [Op.like]: `%${filters.search}%` };
      }

      const books = await Book.findAll({
        where: whereClause,
        include: [{
          model: Category,
          attributes: ['CategoryName']
        }],
        limit: filters.limit || 50,
        offset: filters.offset || 0
      });

      return books;
    } catch (error) {
      throw new Error(`Error fetching books: ${error.message}`);
    }
  }

  async getBookById(bookId) {
    try {
      const book = await Book.findByPk(bookId, {
        include: [{
          model: Category,
          attributes: ['CategoryName']
        }]
      });
      
      if (!book) {
        throw new Error('Book not found');
      }
      
      return book;
    } catch (error) {
      throw new Error(`Error fetching book: ${error.message}`);
    }
  }

  async createBook(bookData) {
    try {
      const book = await Book.create(bookData);
      return book;
    } catch (error) {
      throw new Error(`Error creating book: ${error.message}`);
    }
  }
}

module.exports = new BookService();