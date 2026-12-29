const express = require('express');
const academicController = require('../controllers/academicController');
const { protect } = require('../middleware/authMiddleware');
const {
  syllabusAnalysisValidation,
  studyPlanValidation,
  practiceQuestionsValidation,
  academicChatValidation,
  validateRequest,
} = require('../utils/validators');

const router = express.Router();

router.use(protect);
router.post(
  '/important-topics',
  syllabusAnalysisValidation,
  validateRequest,
  academicController.extractImportantTopics
);
router.post(
  '/study-plan',
  studyPlanValidation,
  validateRequest,
  academicController.generateStudyPlan
);
router.get('/study-plans', academicController.getStudyPlans);
router.delete('/study-plans/:id', academicController.deleteStudyPlan);
router.post(
  '/practice-questions',
  practiceQuestionsValidation,
  validateRequest,
  academicController.generatePracticeQuestions
);
router.post(
  '/chat',
  academicChatValidation,
  validateRequest,
  academicController.askAcademicQuestion
);

module.exports = router;
