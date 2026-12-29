const { parsePdfWithPages } = require('../utils/pdfParser');
const { chunkPages, DEFAULT_CHUNK_SIZE_TOKENS, DEFAULT_OVERLAP_TOKENS } = require('../utils/chunkText');

/**
 * Extracts text per page from a stored PDF and creates configurable overlapping chunks.
 * NOTE: Embeddings are intentionally NOT generated in Phase 4 (handled in Phase 5).
 */
async function processPdfFile(filePath, chunkOptions = {}) {
  const parsed = await parsePdfWithPages(filePath);

  if (parsed.isEmpty) {
    return {
      ...parsed,
      chunks: [],
    };
  }

  const chunks = chunkPages(parsed.pages, {
    chunkSizeTokens: chunkOptions.chunkSizeTokens || DEFAULT_CHUNK_SIZE_TOKENS,
    overlapTokens:
      chunkOptions.overlapTokens !== undefined
        ? chunkOptions.overlapTokens
        : DEFAULT_OVERLAP_TOKENS,
  });

  return {
    ...parsed,
    chunks,
  };
}

module.exports = {
  processPdfFile,
};
