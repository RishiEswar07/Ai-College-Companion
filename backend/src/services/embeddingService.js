const { prisma } = require('../config/database');
const {
  getGeminiClient,
  getRuntimeConfig,
  normalizeGeminiError,
  withTimeout,
  withRetry,
} = require('../config/gemini');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * L2-normalizes a vector (recommended by Google for truncated MRL embeddings from gemini-embedding-001).
 */
function normalizeVector(values) {
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    sumSq += values[i] * values[i];
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm === 0) {
    throw new AppError('Received invalid zero-norm embedding vector from Gemini.', 502);
  }
  return values.map((v) => v / norm);
}

function validateEmbedding(values, expectedDimensions) {
  if (!Array.isArray(values) || values.length !== expectedDimensions) {
    throw new AppError(
      `Invalid embedding dimensions received (expected ${expectedDimensions}, got ${Array.isArray(values) ? values.length : 'non-array'}).`,
      502
    );
  }
  for (let i = 0; i < values.length; i++) {
    if (typeof values[i] !== 'number' || !Number.isFinite(values[i])) {
      throw new AppError('Embedding vector contains invalid non-numeric values.', 502);
    }
  }
  return normalizeVector(values);
}

function toPgVectorLiteral(values) {
  return `[${values.map((v) => Number(v.toFixed(7))).join(',')}]`;
}

/**
 * Generates a single 768-dimensional embedding vector using gemini-embedding-001.
 */
async function generateEmbedding(text, taskType = 'RETRIEVAL_DOCUMENT') {
  const cleaned = String(text || '').trim();
  if (!cleaned) {
    throw new AppError('Cannot generate embedding for empty text.', 400);
  }

  const ai = getGeminiClient();
  const cfg = getRuntimeConfig();

  try {
    const response = await withRetry(() =>
      withTimeout(
        ai.models.embedContent({
          model: cfg.embeddingModel,
          contents: cleaned,
          config: {
            outputDimensionality: cfg.embeddingDimensions,
            taskType,
          },
        }),
        cfg.timeoutMs,
        'Gemini embedding request'
      )
    );

    const values = response?.embeddings?.[0]?.values || response?.embedding?.values;
    return validateEmbedding(values, cfg.embeddingDimensions);
  } catch (err) {
    throw normalizeGeminiError(err, 'Failed to generate text embedding.');
  }
}

/**
 * Generates embeddings for an array of document chunks and stores them in PostgreSQL pgvector.
 * Uses small sequential/controlled batches to stay safely within Gemini API rate limits.
 */
async function embedAndStoreChunks(chunkRecords) {
  if (!Array.isArray(chunkRecords) || chunkRecords.length === 0) {
    return { embeddedCount: 0, dimensions: getRuntimeConfig().embeddingDimensions };
  }

  const cfg = getRuntimeConfig();
  let embeddedCount = 0;

  for (const chunk of chunkRecords) {
    const vector = await generateEmbedding(chunk.chunkText, 'RETRIEVAL_DOCUMENT');
    const literal = toPgVectorLiteral(vector);

    await prisma.$executeRaw`
      UPDATE "DocumentChunks"
      SET "embedding" = ${literal}::vector
      WHERE "id" = ${chunk.id}
    `;
    embeddedCount += 1;
  }

  return {
    embeddedCount,
    dimensions: cfg.embeddingDimensions,
    model: cfg.embeddingModel,
  };
}

module.exports = {
  generateEmbedding,
  embedAndStoreChunks,
  validateEmbedding,
  normalizeVector,
  toPgVectorLiteral,
};
