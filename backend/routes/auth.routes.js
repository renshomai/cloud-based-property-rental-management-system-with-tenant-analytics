const express  = require('express');
const multer   = require('multer');
const { register, login, verifyOtp, updateProfile, forgotPassword, resetPassword, uploadAvatar, getAvatar } = require('../controllers/auth.controller');
const auth = require('../middleware/auth.middleware');

const router     = express.Router();
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.post('/register',        register);
router.post('/login',           login);
router.post('/verify-otp',      verifyOtp);
router.patch('/profile',        auth, updateProfile);
router.post('/forgot-password',   forgotPassword);
router.post('/reset-password',    resetPassword);
router.post('/avatar',            auth, avatarUpload.single('avatar'), uploadAvatar);
router.get('/avatar/:userId',     getAvatar);

module.exports = router;
