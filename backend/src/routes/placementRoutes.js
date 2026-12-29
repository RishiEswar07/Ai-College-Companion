const express = require('express');
const placementController = require('../controllers/placementController');
const { protect } = require('../middleware/authMiddleware');
const {
  placementCheckValidation,
  resumeAnalysisValidation,
  validateRequest,
} = require('../utils/validators');

const router = express.Router();

router.use(protect);
router.post(
  '/check-eligibility',
  placementCheckValidation,
  validateRequest,
  placementController.checkEligibility
);
router.post(
  '/analyze-resume',
  resumeAnalysisValidation,
  validateRequest,
  placementController.analyzeResume
);
router.get('/recommendations', placementController.getRecommendations);
router.delete('/checks/:id', placementController.deleteCheck);

module.exports = router;
