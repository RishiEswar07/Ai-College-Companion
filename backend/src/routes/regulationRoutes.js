const express = require('express');
const regulationController = require('../controllers/regulationController');
const { protect } = require('../middleware/authMiddleware');
const {
  regulationCompareValidation,
  regulationExplainValidation,
  validateRequest,
} = require('../utils/validators');

const router = express.Router();

router.use(protect);
router.post(
  '/compare',
  regulationCompareValidation,
  validateRequest,
  regulationController.compareRegulations
);
router.post(
  '/explain',
  regulationExplainValidation,
  validateRequest,
  regulationController.explainRegulation
);

module.exports = router;
