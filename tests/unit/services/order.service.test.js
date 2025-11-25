const OrderService = require('../../../src/services/order/order.service');
const Order = require('../../../src/models/Order');
const Cart = require('../../../src/models/Cart');
const User = require('../../../src/models/User');
const Book = require('../../../src/models/Book');
const inventoryService = require('../../../src/services/inventory/inventory.service');

// Mock dependencies
jest.mock('../../../src/models/Order');
jest.mock('../../../src/models/Cart');
jest.mock('../../../src/models/User');
jest.mock('../../../src/models/Book');
jest.mock('../../../src/services/inventory/inventory.service');
jest.mock('../../../src/services/notification/email.service');

describe('OrderService', () => {
  let mockUser, mockCart, mockBook, mockOrder;

  beforeEach(() => {
    jest.clearAllMocks();

    mockUser = {
      _id: 'user123',
      universityId: 'STU001',
      firstName: 'John',
      lastName: 'Doe',
      email: 'john.doe@university.edu',
      role: 'student'
    };

    mockBook = {
      _id: 'book123',
      title: 'Test Book',
      inventory: { quantity: 10 },
      currentPrice: 50,
      studentPrice: 40
    };

    mockCart = {
      user: 'user123',
      items: [
        {
          book: mockBook,
          quantity: 2,
          price: 50,
          studentPrice: 40
        }
      ],
      coupon: null,
      clearCart: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(true)
    };

    mockOrder = {
      _id: 'order123',
      orderNumber: 'ORD-20231201-0001',
      user: mockUser,
      items: mockCart.items,
      totalAmount: {
        subtotal: 80,
        discount: 0,
        tax: 6.4,
        shipping: 0,
        grandTotal: 86.4
      },
      status: 'pending',
      save: jest.fn().mockResolvedValue(true)
    };
  });

  describe('createOrder', () => {
    it('should create an order successfully', async () => {
      // Arrange
      User.findById.mockResolvedValue(mockUser);
      Cart.findOne.mockResolvedValue(mockCart);
      Book.findById.mockResolvedValue(mockBook);
      Order.mockImplementation(() => mockOrder);
      inventoryService.updateStock.mockResolvedValue(true);

      const orderData = {
        paymentMethod: 'credit_card',
        shippingAddress: {
          street: '123 Main St',
          city: 'Test City',
          state: 'TS',
          zipCode: '12345'
        },
        shippingMethod: 'pickup'
      };

      // Act
      const result = await OrderService.createOrder('user123', orderData);

      // Assert
      expect(User.findById).toHaveBeenCalledWith('user123');
      expect(Cart.findOne).toHaveBeenCalledWith({ user: 'user123' });
      expect(Book.findById).toHaveBeenCalledWith('book123');
      expect(inventoryService.updateStock).toHaveBeenCalledWith(
        'book123',
        -2,
        'sale',
        'Order: ORD-20231201-0001'
      );
      expect(mockCart.clearCart).toHaveBeenCalled();
      expect(result).toHaveProperty('orderNumber', 'ORD-20231201-0001');
    });

    it('should throw error for empty cart', async () => {
      // Arrange
      User.findById.mockResolvedValue(mockUser);
      Cart.findOne.mockResolvedValue({ ...mockCart, items: [] });

      // Act & Assert
      await expect(OrderService.createOrder('user123', {}))
        .rejects
        .toThrow('Cart is empty');
    });

    it('should throw error for insufficient inventory', async () => {
      // Arrange
      User.findById.mockResolvedValue(mockUser);
      Cart.findOne.mockResolvedValue(mockCart);
      Book.findById.mockResolvedValue({
        ...mockBook,
        inventory: { quantity: 1 }
      });

      // Act & Assert
      await expect(OrderService.createOrder('user123', {}))
        .rejects
        .toThrow('Insufficient inventory for Test Book. Available: 1');
    });
  });

  describe('getOrderById', () => {
    it('should return order for valid user', async () => {
      // Arrange
      Order.findOne.mockResolvedValue(mockOrder);

      // Act
      const result = await OrderService.getOrderById('order123', 'user123');

      // Assert
      expect(Order.findOne).toHaveBeenCalledWith({
        _id: 'order123',
        user: 'user123'
      });
      expect(result).toEqual(mockOrder);
    });

    it('should throw error for non-existent order', async () => {
      // Arrange
      Order.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(OrderService.getOrderById('order123', 'user123'))
        .rejects
        .toThrow('Order not found');
    });
  });

  describe('updateOrderStatus', () => {
    it('should update order status successfully', async () => {
      // Arrange
      Order.findById.mockResolvedValue(mockOrder);
      Order.findByIdAndUpdate.mockResolvedValue({ ...mockOrder, status: 'confirmed' });

      // Act
      const result = await OrderService.updateOrderStatus('order123', 'confirmed');

      // Assert
      expect(Order.findById).toHaveBeenCalledWith('order123');
      expect(Order.findByIdAndUpdate).toHaveBeenCalled();
      expect(result.status).toBe('confirmed');
    });

    it('should throw error for invalid status transition', async () => {
      // Arrange
      Order.findById.mockResolvedValue({
        ...mockOrder,
        status: 'delivered'
      });

      // Act & Assert
      await expect(OrderService.updateOrderStatus('order123', 'pending'))
        .rejects
        .toThrow('Invalid status transition from delivered to pending');
    });
  });
});