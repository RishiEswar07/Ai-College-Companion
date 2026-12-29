const express = require('express');
const chatController = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const { askChatValidation, validateRequest } = require('../utils/validators');

const router = express.Router();

router.use(protect);
router.post('/ask', askChatValidation, validateRequest, chatController.askQuestion);
router.get('/history', chatController.getChatHistory);
router.get('/:id', chatController.getChatById);
router.delete('/:id', chatController.deleteChat);

module.exports = router;
