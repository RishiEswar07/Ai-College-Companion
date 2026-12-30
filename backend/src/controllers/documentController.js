const { prisma } = require('../config/database');
const storageService = require('../services/storageService');
const { processPdfFile } = require('../services/pdfService');
const { embedAndStoreChunks } = require('../services/embeddingService');
const { AppError } = require('../middleware/errorMiddleware');

const CATEGORY_MAP = {
  SYLLABUS: 'SYLLABUS',
  TIMETABLE: 'TIMETABLE',
  REGULATIONS: 'REGULATIONS',
  PLACEMENT: 'PLACEMENT',
  CIRCULARS: 'CIRCULARS',
  'ACADEMIC MATERIALS': 'ACADEMIC_MATERIALS',
  ACADEMIC_MATERIALS: 'ACADEMIC_MATERIALS',
  OTHER: 'OTHER',
};

const VALID_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'];

function normalizeCategory(input) {
  if (!input) return 'OTHER';
  const key = String(input).trim().toUpperCase();
  return CATEGORY_MAP[key] || null;
}

function serializeDocument(doc) {
  return {
    id: doc.id,
    userId: doc.userId,
    originalFileName: doc.originalFileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    category: doc.category,
    isCollegeWide: doc.isCollegeWide,
    pageCount: doc.pageCount,
    processingStatus: doc.processingStatus,
    processingError: doc.processingError,
    chunkCount: doc._count?.chunks ?? doc.chunks?.length ?? 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    owner: doc.user
      ? {
          id: doc.user.id,
          name: doc.user.name,
          role: doc.user.role,
        }
      : undefined,
  };
}

function canReadDocument(doc, user) {
  if (user.role === 'ADMIN') return true;
  if (doc.isCollegeWide) return true;
  return doc.userId === user.id;
}

function canDeleteDocument(doc, user) {
  if (user.role === 'ADMIN') {
    return doc.userId === user.id || doc.isCollegeWide;
  }
  return doc.userId === user.id && !doc.isCollegeWide;
}

/**
 * POST /api/documents/upload
 * Securely uploads a PDF, extracts per-page text, creates ~800-token overlapping chunks,
 * and stores metadata + chunks in Supabase PostgreSQL (no embeddings generated in Phase 4).
 */
const uploadDocument = async (req, res, next) => {
  const uploadedFile = req.file;
  const fileHash = req.fileHash;
  let documentRecord = null;

  try {
    const category = normalizeCategory(req.body.category || 'OTHER');
    if (!category) {
      await storageService.deleteFile(uploadedFile.filename);
      return next(
        new AppError(
          'Invalid document category. Allowed: Syllabus, Timetable, Regulations, Placement, Circulars, Academic Materials, Other.',
          400
        )
      );
    }

    // Only ADMIN users can mark a document as college-wide
    const requestedCollegeWide =
      req.body.isCollegeWide === true || req.body.isCollegeWide === 'true';
    const isCollegeWide = req.user.role === 'ADMIN' && requestedCollegeWide;

    const existingDuplicate = await prisma.document.findFirst({
      where: {
        userId: req.user.id,
        fileHash,
      },
      select: { id: true, originalFileName: true },
    });

    if (existingDuplicate) {
      await storageService.deleteFile(uploadedFile.filename);
      return next(
        new AppError(
          `This exact PDF has already been uploaded as "${existingDuplicate.originalFileName}".`,
          409
        )
      );
    }

    const safeOriginalName = storageService.sanitizeOriginalFilename(uploadedFile.originalname);

    // Optional configurable chunking parameters (validated)
    const chunkSizeTokens = req.body.chunkSizeTokens
      ? Number(req.body.chunkSizeTokens)
      : undefined;
    const overlapTokens = req.body.overlapTokens
      ? Number(req.body.overlapTokens)
      : undefined;

    if (
      chunkSizeTokens !== undefined &&
      (!Number.isInteger(chunkSizeTokens) || chunkSizeTokens < 100 || chunkSizeTokens > 4000)
    ) {
      await storageService.deleteFile(uploadedFile.filename);
      return next(new AppError('chunkSizeTokens must be an integer between 100 and 4000.', 400));
    }

    if (
      overlapTokens !== undefined &&
      (!Number.isInteger(overlapTokens) || overlapTokens < 0 || (chunkSizeTokens && overlapTokens >= chunkSizeTokens))
    ) {
      await storageService.deleteFile(uploadedFile.filename);
      return next(new AppError('overlapTokens must be a non-negative integer smaller than chunkSizeTokens.', 400));
    }

    documentRecord = await prisma.document.create({
      data: {
        userId: req.user.id,
        fileName: uploadedFile.filename,
        originalFileName: safeOriginalName,
        filePath: uploadedFile.filename, // relative filename inside private UPLOAD_ROOT
        fileHash,
        mimeType: uploadedFile.mimetype,
        fileSize: uploadedFile.size,
        category,
        isCollegeWide,
        processingStatus: 'PROCESSING',
      },
      include: {
        user: { select: { id: true, name: true, role: true } },
        _count: { select: { chunks: true } },
      },
    });

    let processed;
    try {
      processed = await processPdfFile(uploadedFile.path, {
        chunkSizeTokens,
        overlapTokens,
      });
    } catch (parseErr) {
      const failedDoc = await prisma.document.update({
        where: { id: documentRecord.id },
        data: {
          processingStatus: 'FAILED',
          processingError:
            parseErr.code === 'PDF_CORRUPTED'
              ? 'The uploaded PDF appears to be corrupted or unreadable.'
              : 'Failed to extract text from this PDF document.',
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
          _count: { select: { chunks: true } },
        },
      });

      return res.status(422).json({
        success: false,
        message: failedDoc.processingError,
        document: serializeDocument(failedDoc),
      });
    }

    if (processed.isEmpty) {
      const emptyDoc = await prisma.document.update({
        where: { id: documentRecord.id },
        data: {
          pageCount: processed.pageCount,
          processingStatus: 'FAILED',
          processingError:
            'No readable text was found in this PDF. It may be blank or scanned as images without OCR text.',
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
          _count: { select: { chunks: true } },
        },
      });

      return res.status(422).json({
        success: false,
        message: emptyDoc.processingError,
        document: serializeDocument(emptyDoc),
      });
    }

    // Store extracted text, page count, and chunks atomically in a single batched round-trip
    // (avoids Prisma's 5s default interactive transaction timeout on multi-page PDFs over remote DB)
    const createdChunks = await prisma.$transaction(
      async (tx) => {
        const records =
          processed.chunks.length > 0
            ? await tx.documentChunk.createManyAndReturn({
                data: processed.chunks.map((chunk) => ({
                  documentId: documentRecord.id,
                  chunkText: chunk.chunkText,
                  pageNumber: chunk.pageNumber,
                  chunkIndex: chunk.chunkIndex,
                  tokenCount: chunk.tokenCount,
                })),
                select: {
                  id: true,
                  chunkText: true,
                  pageNumber: true,
                  chunkIndex: true,
                },
              })
            : [];

        await tx.document.update({
          where: { id: documentRecord.id },
          data: {
            extractedText: processed.fullText,
            pageCount: processed.pageCount,
            processingStatus: 'PROCESSING',
            processingError: null,
          },
        });

        return records;
      },
      { maxWait: 10000, timeout: 30000 }
    );

    // Generate and store 768-dim Gemini embeddings in pgvector
    let embeddingResult;
    try {
      embeddingResult = await embedAndStoreChunks(createdChunks);
    } catch (embedErr) {
      const failedDoc = await prisma.document.update({
        where: { id: documentRecord.id },
        data: {
          processingStatus: 'FAILED',
          processingError:
            embedErr.message || 'Failed to generate vector embeddings for this document.',
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
          _count: { select: { chunks: true } },
        },
      });

      return res.status(embedErr.statusCode || 502).json({
        success: false,
        message: failedDoc.processingError,
        document: serializeDocument(failedDoc),
      });
    }

    await prisma.document.update({
      where: { id: documentRecord.id },
      data: {
        processingStatus: 'COMPLETED',
        processingError: null,
      },
    });

    const completedDoc = await prisma.document.findUnique({
      where: { id: documentRecord.id },
      include: {
        user: { select: { id: true, name: true, role: true } },
        _count: { select: { chunks: true } },
      },
    });

    return res.status(201).json({
      success: true,
      message: `PDF uploaded, chunked, and indexed with ${embeddingResult.embeddedCount} embedding(s) (${embeddingResult.dimensions} dims).`,
      document: serializeDocument(completedDoc),
      embedding: {
        model: embeddingResult.model,
        dimensions: embeddingResult.dimensions,
        embeddedCount: embeddingResult.embeddedCount,
      },
    });
  } catch (err) {
    if (!documentRecord && uploadedFile?.filename) {
      await storageService.deleteFile(uploadedFile.filename);
    }
    return next(err);
  }
};

/**
 * GET /api/documents
 * Lists authorized documents with optional category, status, and search filters.
 */
const getDocuments = async (req, res, next) => {
  try {
    const { category, status, search } = req.query;
    const whereClauses = [];

    if (req.user.role !== 'ADMIN') {
      whereClauses.push({
        OR: [{ userId: req.user.id }, { isCollegeWide: true }],
      });
    }

    if (category && category !== 'All') {
      const normalized = normalizeCategory(category);
      if (!normalized) {
        return next(new AppError('Invalid category filter.', 400));
      }
      whereClauses.push({ category: normalized });
    }

    if (status && status !== 'All') {
      const upperStatus = String(status).trim().toUpperCase();
      if (!VALID_STATUSES.includes(upperStatus)) {
        return next(new AppError('Invalid processing status filter.', 400));
      }
      whereClauses.push({ processingStatus: upperStatus });
    }

    if (search && String(search).trim()) {
      whereClauses.push({
        originalFileName: {
          contains: String(search).trim(),
          mode: 'insensitive',
        },
      });
    }

    const documents = await prisma.document.findMany({
      where: whereClauses.length > 0 ? { AND: whereClauses } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, role: true } },
        _count: { select: { chunks: true } },
      },
    });

    return res.status(200).json({
      success: true,
      count: documents.length,
      documents: documents.map(serializeDocument),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/documents/:id
 * Returns full authorized document metadata and chunk references.
 */
const getDocumentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const doc = await prisma.document.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, role: true } },
        chunks: {
          orderBy: { chunkIndex: 'asc' },
          select: {
            id: true,
            pageNumber: true,
            chunkIndex: true,
            tokenCount: true,
            chunkText: true,
            createdAt: true,
          },
        },
      },
    });

    if (!doc) {
      return next(new AppError('Document not found.', 404));
    }

    if (!canReadDocument(doc, req.user)) {
      return next(new AppError('Access denied. You do not have permission to view this document.', 403));
    }

    return res.status(200).json({
      success: true,
      document: {
        ...serializeDocument(doc),
        extractedTextPreview: doc.extractedText ? doc.extractedText.slice(0, 1500) : null,
        chunks: doc.chunks,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/documents/:id
 * Verifies ownership, deletes DB record (cascading DocumentChunks), and removes stored PDF file.
 */
const deleteDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    const doc = await prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        fileName: true,
        filePath: true,
        originalFileName: true,
        isCollegeWide: true,
      },
    });

    if (!doc) {
      return next(new AppError('Document not found.', 404));
    }

    if (!canDeleteDocument(doc, req.user)) {
      return next(
        new AppError('Access denied. You do not have permission to delete this document.', 403)
      );
    }

    await prisma.document.delete({ where: { id: doc.id } });
    await storageService.deleteFile(doc.fileName || doc.filePath);

    return res.status(200).json({
      success: true,
      message: `"${doc.originalFileName}" was deleted successfully.`,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  uploadDocument,
  getDocuments,
  getDocumentById,
  deleteDocument,
};
