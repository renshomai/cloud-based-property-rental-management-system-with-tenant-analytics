<<<<<<< HEAD
const express = require('express');
const authController = require('../controllers/auth.controller');
const { verifyJWT } = require('../middleware/auth.middleware');
=======
const express  = require('express');
const multer   = require('multer');
const { register, login, verifyOtp, updateProfile, forgotPassword, resetPassword, uploadAvatar, getAvatar } = require('../controllers/auth.controller');
const auth = require('../middleware/auth.middleware');
>>>>>>> rence

const router     = express.Router();
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

<<<<<<< HEAD
/**
 * Public routes (no JWT required)
 */
router.post('/register', authController.register);
router.post('/login', authController.login);

/**
 * Protected routes (JWT required)
 */
router.get('/verify', verifyJWT, authController.verify);
=======
router.post('/register',        register);
router.post('/login',           login);
router.post('/verify-otp',      verifyOtp);
router.patch('/profile',        auth, updateProfile);
router.post('/forgot-password',   forgotPassword);
router.post('/reset-password',    resetPassword);
router.post('/avatar',            auth, avatarUpload.single('avatar'), uploadAvatar);
router.get('/avatar/:userId',     getAvatar);
>>>>>>> rence

module.exports = router;
