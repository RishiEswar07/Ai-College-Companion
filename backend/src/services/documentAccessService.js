const { prisma } = require('../config/database');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * Fetches an authorized document along with its ordered page-tracked chunks.
 * Enforces ownership (STUDENT sees own + college-wide; ADMIN sees all) and never exposes filePath.
 */
async function getAuthorizedDocumentWithChunks(documentId, user, { maxChars = 40000 } = {}) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      userId: true,
      originalFileName: true,
      category: true,
      isCollegeWide: true,
      pageCount: true,
      processingStatus: true,
      chunks: {
        orderBy: { chunkIndex: 'asc' },
        select: {
          id: true,
          pageNumber: true,
          chunkIndex: true,
          chunkText: true,
        },
      },
    },
  });

  if (!doc) {
    throw new AppError('Selected document was not found.', 404);
  }

  const authorized =
    user.role === 'ADMIN' || doc.isCollegeWide || doc.userId === user.id;
  if (!authorized) {
    throw new AppError('Access denied. You are not authorized to access this document.', 403);
  }

  if (doc.processingStatus !== 'COMPLETED') {
    throw new AppError(
      `Document "${doc.originalFileName}" is not ready for analysis (status: ${doc.processingStatus}).`,
      422
    );
  }

  if (!doc.chunks || doc.chunks.length === 0) {
    throw new AppError(`Document "${doc.originalFileName}" has no extracted text chunks.`, 422);
  }

  // Group text cleanly with exact page headers, respecting prompt budget
  let usedChars = 0;
  const excerptBlocks = [];
  const includedPages = new Set();

  for (const chunk of doc.chunks) {
    const block = `[Document: ${doc.originalFileName} | Page: ${chunk.pageNumber}]\n${chunk.chunkText}`;
    if (usedChars + block.length > maxChars && excerptBlocks.length > 0) {
      break;
    }
    excerptBlocks.push(block);
    includedPages.add(chunk.pageNumber);
    usedChars += block.length;
  }

  const uniqueSources = Array.from(includedPages)
    .sort((a, b) => a - b)
    .map((pageNumber) => ({
      documentId: doc.id,
      fileName: doc.originalFileName,
      pageNumber,
    }));

  return {
    document: doc,
    contextText: excerptBlocks.join('\n\n---\n\n'),
    sources: uniqueSources,
    truncated: usedChars >= maxChars,
  };
}

/**
 * Helper to validate page references returned by Gemini against actual pages in a document.
 */
function buildValidatedSources(doc, rawPages = []) {
  const validPages = new Set(doc.chunks.map((c) => c.pageNumber));
  const pages = Array.isArray(rawPages)
    ? [...new Set(rawPages.map((p) => Number(p)).filter((p) => Number.isInteger(p) && validPages.has(p)))]
    : [];

  const finalPages = pages.length > 0 ? pages.sort((a, b) => a - b) : [];
  return finalPages.map((pageNumber) => ({
    documentId: doc.id,
    fileName: doc.originalFileName,
    pageNumber,
  }));
}

module.exports = {
  getAuthorizedDocumentWithChunks,
  buildValidatedSources,
};
