const express = require('express');
const router = express.Router();

// Simple auth routes - sẽ được tích hợp vào server.js chính
router.post('/login', (req, res) => {
  res.json({
    success: true,
    message: 'Auth route - use /api/auth/login directly'
  });
});

router.post('/register', (req, res) => {
  res.json({
    success: true,
    message: 'Auth route - use /api/auth/register directly'
  });
});

module.exports = router;