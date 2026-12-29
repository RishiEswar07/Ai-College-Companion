const DEFAULT_CHUNK_SIZE_TOKENS = Number(process.env.RAG_CHUNK_SIZE_TOKENS) || 800;
const DEFAULT_OVERLAP_TOKENS = Number(process.env.RAG_CHUNK_OVERLAP_TOKENS) || 150;

/**
 * Estimates token count conservatively (~4 characters per token, minimum 1 per non-empty string).
 */
function estimateTokens(text) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return Math.ceil(cleaned.length / 4);
}

/**
 * Splits a single page's text into overlapping word-boundary chunks.
 */
function chunkSinglePageText(text, options = {}) {
  const chunkSizeTokens = Number(options.chunkSizeTokens) || DEFAULT_CHUNK_SIZE_TOKENS;
  const overlapTokens =
    options.overlapTokens !== undefined ? Number(options.overlapTokens) : DEFAULT_OVERLAP_TOKENS;

  if (chunkSizeTokens <= 0) {
    throw new Error('chunkSizeTokens must be a positive number.');
  }
  if (overlapTokens < 0 || overlapTokens >= chunkSizeTokens) {
    throw new Error('overlapTokens must be non-negative and smaller than chunkSizeTokens.');
  }

  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  // Approximate chars budget per chunk using 4 chars/token heuristic
  const maxChars = chunkSizeTokens * 4;
  const overlapChars = overlapTokens * 4;

  const chunks = [];
  let startIdx = 0;

  while (startIdx < words.length) {
    let endIdx = startIdx;
    let currentLen = 0;

    while (endIdx < words.length) {
      const nextLen = currentLen + (endIdx > startIdx ? 1 : 0) + words[endIdx].length;
      if (endIdx > startIdx && nextLen > maxChars) {
        break;
      }
      currentLen = nextLen;
      endIdx += 1;
    }

    const chunkText = words.slice(startIdx, endIdx).join(' ');
    chunks.push({
      chunkText,
      tokenCount: estimateTokens(chunkText),
    });

    if (endIdx >= words.length) break;

    // Walk backwards from endIdx to preserve approximately overlapTokens of context
    let nextStart = endIdx;
    let retainedLen = 0;
    while (nextStart > startIdx + 1 && retainedLen < overlapChars) {
      nextStart -= 1;
      retainedLen += words[nextStart].length + 1;
    }

    startIdx = nextStart > startIdx ? nextStart : endIdx;
  }

  return chunks;
}

/**
 * Chunks an array of page objects ({ pageNumber, text }) into RAG-ready records
 * preserving exact pageNumber and sequential chunkIndex.
 */
function chunkPages(pages, options = {}) {
  const results = [];
  let chunkIndex = 0;

  for (const page of pages) {
    if (!page.text || !page.text.trim()) continue;
    const pageChunks = chunkSinglePageText(page.text, options);

    for (const chunk of pageChunks) {
      results.push({
        chunkText: chunk.chunkText,
        pageNumber: page.pageNumber,
        chunkIndex,
        tokenCount: chunk.tokenCount,
      });
      chunkIndex += 1;
    }
  }

  return results;
}

module.exports = {
  estimateTokens,
  chunkSinglePageText,
  chunkPages,
  DEFAULT_CHUNK_SIZE_TOKENS,
  DEFAULT_OVERLAP_TOKENS,
};
