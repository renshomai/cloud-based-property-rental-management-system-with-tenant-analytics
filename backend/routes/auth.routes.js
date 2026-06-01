const express = require('express');
const authController = require('../controllers/auth.controller');
const { verifyJWT } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * Public routes (no JWT required)
 */
router.post('/register', authController.register);
router.post('/login', authController.login);

/**
 * Protected routes (JWT required)
 */
router.get('/verify', verifyJWT, authController.verify);

module.exports = router;
