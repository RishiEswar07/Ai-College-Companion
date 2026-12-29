const express = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { registerValidation, loginValidation, validateRequest } = require('../utils/validators');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

router.post('/register', authLimiter, registerValidation, validateRequest, authController.register);
router.post('/login', authLimiter, loginValidation, validateRequest, authController.login);
router.get('/profile', protect, authController.getProfile);
router.post('/logout', protect, authController.logout);
router.get('/admin-check', protect, authorize('ADMIN'), authController.adminCheck);
router.get('/admin-stats', protect, authorize('ADMIN'), authController.getAdminStats);

module.exports = router;
