const fs = require('fs');
const { PDFParse } = require('pdf-parse');

function normalizeText(text) {
  return String(text || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Extracts text from a PDF file using pdf-parse v2 while preserving exact 1-based page numbers.
 */
async function parsePdfWithPages(filePath) {
  const dataBuffer = await fs.promises.readFile(filePath);
  const parser = new PDFParse({ data: new Uint8Array(dataBuffer) });

  let result;
  try {
    result = await parser.getText();
  } catch (err) {
    const error = new Error('The uploaded PDF appears to be corrupted or unreadable.');
    error.code = 'PDF_CORRUPTED';
    error.cause = err;
    throw error;
  } finally {
    await parser.destroy().catch(() => {});
  }

  const pages = (result.pages || [])
    .map((p) => ({
      pageNumber: Number(p.num),
      text: normalizeText(p.text),
    }))
    .sort((a, b) => a.pageNumber - b.pageNumber);

  const nonEmptyPages = pages.filter((p) => p.text.length > 0);
  const fullText = nonEmptyPages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n')
    .trim();

  return {
    pageCount: result.total || pages.length,
    pages,
    fullText,
    isEmpty: fullText.length === 0,
  };
}

module.exports = {
  parsePdfWithPages,
  normalizeText,
};
