const express = require('express');
const documentController = require('../controllers/documentController');
const { protect } = require('../middleware/authMiddleware');
const { uploadPdf, validatePdfSignature } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);
router.post('/upload', uploadPdf, validatePdfSignature, documentController.uploadDocument);
router.get('/', documentController.getDocuments);
router.get('/:id', documentController.getDocumentById);
router.delete('/:id', documentController.deleteDocument);

module.exports = router;
