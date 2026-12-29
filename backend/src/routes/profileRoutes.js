const express = require('express');
const profileController = require('../controllers/profileController');
const { protect } = require('../middleware/authMiddleware');
const { updateProfileValidation, validateRequest } = require('../utils/validators');

const router = express.Router();

router.use(protect);
router.get('/', profileController.getProfile);
router.put('/', updateProfileValidation, validateRequest, profileController.updateProfile);

module.exports = router;
