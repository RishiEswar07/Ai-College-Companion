const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Uploads are stored outside any static public directory.
// This abstraction allows swapping local disk storage for cloud storage (e.g., S3 / Supabase Storage) later.
const UPLOAD_ROOT = path.resolve(__dirname, '..', '..', 'uploads');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  }
}

function generateSecureFilename(ext = '.pdf') {
  const safeExt = ext.toLowerCase() === '.pdf' ? '.pdf' : '.bin';
  return `${crypto.randomUUID()}${safeExt}`;
}

function sanitizeOriginalFilename(rawName = 'document.pdf') {
  const base = path.basename(String(rawName))
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .trim();
  const safe = base.length > 0 ? base : 'document.pdf';
  return safe.slice(0, 200);
}

/**
 * Resolves a stored relative path strictly inside UPLOAD_ROOT to prevent path traversal.
 */
function resolveSafePath(relativePath) {
  const resolved = path.resolve(UPLOAD_ROOT, path.basename(String(relativePath)));
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Invalid storage path detected.');
  }
  return resolved;
}

async function computeFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function readMagicBytes(filePath, length = 5) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function deleteFile(storedPath) {
  if (!storedPath) return;
  try {
    const safePath = resolveSafePath(storedPath);
    await fs.promises.unlink(safePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Failed to delete stored file:', err.message);
    }
  }
}

module.exports = {
  UPLOAD_ROOT,
  ensureUploadDir,
  generateSecureFilename,
  sanitizeOriginalFilename,
  resolveSafePath,
  computeFileHash,
  readMagicBytes,
  deleteFile,
};
