const express = require('express');
const router = express.Router();
const databaseController = require('../controllers/database.controller');

// Public routes for database testing
router.get('/test-connection', databaseController.testConnection);
router.get('/check-data', databaseController.checkSampleData);
router.get('/test-relationships', databaseController.testRelationships);
router.get('/test-crud', databaseController.testCRUDOperations);

module.exports = router;