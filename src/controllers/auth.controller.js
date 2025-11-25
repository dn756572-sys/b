// Simple auth controller - sẽ được tích hợp
const authController = {
  login: async (req, res) => {
    res.json({ message: 'Use direct route in server.js' });
  },
  
  register: async (req, res) => {
    res.json({ message: 'Use direct route in server.js' });
  }
};

module.exports = authController;