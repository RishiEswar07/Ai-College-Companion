const { GoogleGenAI } = require('@google/genai');
const { AppError } = require('../middleware/errorMiddleware');

const geminiConfig = {
  apiKey: process.env.GEMINI_API_KEY || '',
  model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  embeddingDimensions: Number(process.env.GEMINI_EMBEDDING_DIMENSIONS) || 768,
  similarityThreshold:
    process.env.RAG_SIMILARITY_THRESHOLD !== undefined
      ? Number(process.env.RAG_SIMILARITY_THRESHOLD)
      : 0.65,
  topK: Number(process.env.RAG_TOP_K) || 6,
  timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 30000,
  isConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 20),
};

let clientInstance = null;

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new AppError('Gemini API is not configured on the server.', 503);
  }
  if (!clientInstance) {
    clientInstance = new GoogleGenAI({ apiKey });
  }
  return clientInstance;
}

function getRuntimeConfig() {
  return {
    model: process.env.GEMINI_MODEL || geminiConfig.model,
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || geminiConfig.embeddingModel,
    embeddingDimensions: Number(process.env.GEMINI_EMBEDDING_DIMENSIONS) || 768,
    similarityThreshold:
      process.env.RAG_SIMILARITY_THRESHOLD !== undefined
        ? Number(process.env.RAG_SIMILARITY_THRESHOLD)
        : 0.65,
    topK: Number(process.env.RAG_TOP_K) || 6,
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 30000,
  };
}

/**
 * Safely classifies Gemini SDK errors without ever exposing secrets or raw API keys.
 */
function normalizeGeminiError(err, fallbackMessage = 'AI service request failed.') {
  const msg = String(err?.message || '');
  const status = err?.status || err?.statusCode;

  if (err instanceof AppError) return err;
  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg)) {
    return new AppError('AI service rate limit reached. Please wait a moment and try again.', 429);
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|permission denied/i.test(msg)) {
    return new AppError('AI service authentication failed on the server.', 502);
  }
  if (status === 404 || /NOT_FOUND|no longer available/i.test(msg)) {
    return new AppError('Configured Gemini model is unavailable. Check GEMINI_MODEL on the server.', 502);
  }
  if (/timeout|timed out|aborted/i.test(msg)) {
    return new AppError('AI service request timed out. Please try again.', 504);
  }
  return new AppError(fallbackMessage, 502);
}

function withTimeout(promise, timeoutMs, label = 'Gemini request') {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new AppError(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`, 504));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function withRetry(fn, retries = 2, baseDelayMs = 800) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err?.status || err?.statusCode;
      const isRetryable =
        status === 429 ||
        status === 503 ||
        status === 500 ||
        /RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|ECONNRESET|fetch failed/i.test(
          String(err?.message || '')
        );
      if (!isRetryable || attempt === retries) {
        throw err;
      }
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastErr;
}

module.exports = {
  geminiConfig,
  getGeminiClient,
  getRuntimeConfig,
  normalizeGeminiError,
  withTimeout,
  withRetry,
};
