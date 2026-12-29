const { body, validationResult } = require('express-validator');

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: errors.array()[0].msg,
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  return next();
};

const registerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Full name is required.')
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be between 2 and 100 characters.'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .isString()
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters.')
    .matches(/[A-Za-z]/)
    .withMessage('Password must include at least one letter.')
    .matches(/\d/)
    .withMessage('Password must include at least one number.'),
];

const loginValidation = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password').isString().notEmpty().withMessage('Password is required.'),
];

const sanitizeStringArray = (value) => {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.map((item) => String(item).trim()).filter(Boolean))].slice(0, 50);
};

const updateProfileValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be between 2 and 100 characters.'),
  body('department')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 120 })
    .withMessage('Department must be 120 characters or fewer.'),
  body('graduationYear')
    .optional({ values: 'null' })
    .custom((val) => val === '' || (Number.isInteger(Number(val)) && Number(val) >= 2000 && Number(val) <= 2040))
    .withMessage('Graduation year must be a valid year between 2000 and 2040.'),
  body('cgpa')
    .optional({ values: 'null' })
    .custom((val) => val === '' || (!Number.isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 10))
    .withMessage('CGPA must be between 0.0 and 10.0.'),
  body('currentArrears')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Current arrears must be a non-negative integer.'),
  body('previousArrears')
    .optional()
    .isInt({ min: 0, max: 100 })
    .withMessage('Previous arrears must be a non-negative integer.'),
  body('technicalSkills')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Technical skills must be a list of up to 50 items.')
    .customSanitizer(sanitizeStringArray),
  body('programmingLanguages')
    .optional()
    .isArray({ max: 50 })
    .withMessage('Programming languages must be a list of up to 50 items.')
    .customSanitizer(sanitizeStringArray),
];

const askChatValidation = [
  body('question')
    .trim()
    .notEmpty()
    .withMessage('Please enter a question.')
    .isLength({ min: 2, max: 2000 })
    .withMessage('Question must be between 2 and 2000 characters.'),
  body('chatId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid conversation ID.'),
  body('category')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Invalid category filter.'),
  body('moduleType')
    .optional({ values: 'falsy' })
    .isIn(['COLLEGE', 'ACADEMIC', 'PLACEMENT', 'REGULATION'])
    .withMessage('Invalid module type.'),
];

const syllabusAnalysisValidation = [
  body('documentId').isUUID().withMessage('Please select a valid uploaded syllabus document.'),
  body('subject')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 160 })
    .withMessage('Subject name must be 160 characters or fewer.'),
];

const studyPlanValidation = [
  body('documentId').isUUID().withMessage('Please select a valid uploaded syllabus document.'),
  body('subject')
    .trim()
    .notEmpty()
    .withMessage('Subject name is required.')
    .isLength({ min: 2, max: 160 })
    .withMessage('Subject name must be between 2 and 160 characters.'),
  body('daysRemaining')
    .isInt({ min: 1, max: 180 })
    .withMessage('Available preparation days must be between 1 and 180.'),
  body('hoursPerDay')
    .isInt({ min: 1, max: 16 })
    .withMessage('Daily study hours must be between 1 and 16.'),
  body('examDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Exam date must be a valid date.'),
  body('difficulty')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 80 }),
];

const practiceQuestionsValidation = [
  body('documentId').isUUID().withMessage('Please select a valid uploaded syllabus document.'),
  body('subject')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 160 }),
  body('marksFilter')
    .optional({ values: 'falsy' })
    .isIn(['ALL', '2', '5', '10'])
    .withMessage('Marks filter must be ALL, 2, 5, or 10.'),
  body('includeAnswers').optional().isBoolean(),
];

const academicChatValidation = [
  body('question')
    .trim()
    .notEmpty()
    .withMessage('Please enter an academic question.')
    .isLength({ min: 2, max: 2000 }),
  body('documentId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid document ID.'),
  body('chatId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid conversation ID.'),
];

const placementCheckValidation = [
  body('documentId').isUUID().withMessage('Please select a valid company placement criteria PDF.'),
  body('companyName')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 160 }),
];

const resumeAnalysisValidation = [
  body('resumeText')
    .trim()
    .notEmpty()
    .withMessage('Please provide your resume summary or skills.')
    .isLength({ min: 10, max: 10000 }),
  body('jobDescription')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 10000 }),
  body('documentId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid placement document ID.'),
];

const regulationCompareValidation = [
  body('baseDocumentId').isUUID().withMessage('Please select a valid base (old) regulation PDF.'),
  body('newDocumentId').isUUID().withMessage('Please select a valid updated (new) regulation PDF.'),
  body('focusTopic')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 300 }),
];

const regulationExplainValidation = [
  body('mode')
    .optional({ values: 'falsy' })
    .isIn(['analyze', 'ask'])
    .withMessage('Mode must be "analyze" or "ask".'),
  body('documentId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid regulation document ID.'),
  body('question')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 2, max: 2000 }),
  body('chatId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('Invalid conversation ID.'),
];

module.exports = {
  validateRequest,
  registerValidation,
  loginValidation,
  updateProfileValidation,
  askChatValidation,
  syllabusAnalysisValidation,
  studyPlanValidation,
  practiceQuestionsValidation,
  academicChatValidation,
  placementCheckValidation,
  resumeAnalysisValidation,
  regulationCompareValidation,
  regulationExplainValidation,
};
