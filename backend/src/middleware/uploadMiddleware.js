const path = require('path');
const multer = require('multer');
const storageService = require('../services/storageService');
const { AppError } = require('./errorMiddleware');

const MAX_UPLOAD_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB) || 10;
const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;
const PDF_SIGNATURE = '%PDF-';

storageService.ensureUploadDir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    storageService.ensureUploadDir();
    cb(null, storageService.UPLOAD_ROOT);
  },
  filename: (req, file, cb) => {
    cb(null, storageService.generateSecureFilename('.pdf'));
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = ext === '.pdf';

  if (!isPdfMime || !isPdfExt) {
    return cb(new AppError('Only valid PDF files (.pdf) are allowed.', 400), false);
  }
  return cb(null, true);
};

const multerInstance = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
});

/**
 * Wraps Multer 2.x single('file') upload with clean HTTP error mapping.
 */
const uploadPdf = (req, res, next) => {
  multerInstance.single('file')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(`PDF file exceeds the maximum allowed size of ${MAX_UPLOAD_SIZE_MB} MB.`, 413));
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        return next(new AppError('Please upload exactly one PDF file using the "file" field.', 400));
      }
      return next(new AppError(`Upload error: ${err.message}`, 400));
    }

    return next(err);
  });
};

/**
 * Validates the actual PDF magic bytes (%PDF-) and computes SHA-256 hash.
 * Deletes the uploaded file immediately if validation fails.
 */
const validatePdfSignature = async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No PDF file provided. Attach a file using the "file" field.', 400));
  }

  try {
    const header = await storageService.readMagicBytes(req.file.path, 5);
    const headerText = header.toString('ascii');

    if (headerText !== PDF_SIGNATURE) {
      await storageService.deleteFile(req.file.filename);
      return next(new AppError('Invalid file signature. Uploaded file is not a genuine PDF document.', 400));
    }

    req.fileHash = await storageService.computeFileHash(req.file.path);
    return next();
  } catch (err) {
    await storageService.deleteFile(req.file.filename);
    return next(err);
  }
};

module.exports = {
  uploadPdf,
  validatePdfSignature,
  MAX_UPLOAD_SIZE_MB,
  MAX_UPLOAD_SIZE_BYTES,
};
