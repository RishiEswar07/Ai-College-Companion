const {
  getGeminiClient,
  getRuntimeConfig,
  normalizeGeminiError,
  withTimeout,
  withRetry,
} = require('../config/gemini');
const { AppError } = require('../middleware/errorMiddleware');

/**
 * Generates text using the configured Gemini model (default: gemini-3.5-flash-lite).
 */
async function generateText({ prompt, systemInstruction, temperature = 0.15, maxOutputTokens = 1024 }) {
  const ai = getGeminiClient();
  const cfg = getRuntimeConfig();

  try {
    const response = await withRetry(() =>
      withTimeout(
        ai.models.generateContent({
          model: cfg.model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
            maxOutputTokens,
          },
        }),
        cfg.timeoutMs,
        'Gemini generation request'
      )
    );

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new AppError('Gemini returned an empty response. Please try rephrasing your request.', 502);
    }
    return {
      text,
      model: cfg.model,
    };
  } catch (err) {
    throw normalizeGeminiError(err, 'Failed to generate AI response.');
  }
}

function parseJsonSafely(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const startObj = cleaned.indexOf('{');
    const endObj = cleaned.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      return JSON.parse(cleaned.slice(startObj, endObj + 1));
    }
    throw new AppError('AI returned malformed structured output. Please try again.', 502);
  }
}

/**
 * Generates strictly structured JSON output from Gemini.
 */
async function generateJson({ prompt, systemInstruction, temperature = 0.1, maxOutputTokens = 2048 }) {
  const ai = getGeminiClient();
  const cfg = getRuntimeConfig();

  try {
    const response = await withRetry(() =>
      withTimeout(
        ai.models.generateContent({
          model: cfg.model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature,
            maxOutputTokens,
            responseMimeType: 'application/json',
          },
        }),
        Math.max(cfg.timeoutMs, 45000),
        'Gemini structured generation request'
      )
    );

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new AppError('Gemini returned an empty structured response.', 502);
    }

    return {
      data: parseJsonSafely(text),
      model: cfg.model,
    };
  } catch (err) {
    throw normalizeGeminiError(err, 'Failed to generate structured AI output.');
  }
}

module.exports = {
  generateText,
  generateJson,
};
