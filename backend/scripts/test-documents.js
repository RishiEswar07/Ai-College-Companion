const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const assert = require('assert');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { prisma, disconnectDatabase } = require('../src/config/database');
const storageService = require('../src/services/storageService');
const { chunkSinglePageText } = require('../src/utils/chunkText');

/**
 * Generates a minimal, spec-compliant PDF buffer with arbitrary page texts (no extra dependencies).
 */
function buildTestPdf(pageTexts = []) {
  const escapePdfText = (s) =>
    String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder
  const pagesId = addObj(''); // placeholder
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = [];
  for (const rawText of pageTexts) {
    // Wrap lines so text stays clean in PDF stream
    const lines = [];
    const words = String(rawText || '').trim().split(/\s+/).filter(Boolean);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).length > 80) {
        lines.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) lines.push(current);

    let stream = 'BT\n/F1 10 Tf\n50 750 Td\n14 TL\n';
    for (const line of lines) {
      stream += `(${escapePdfText(line)}) Tj T*\n`;
    }
    stream += 'ET\n';

    const contentId = addObj(
      `<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}endstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

function makeFormData(buffer, filename, mimeType, extraFields = {}) {
  const form = new FormData();
  const blob = new Blob([buffer], { type: mimeType });
  form.append('file', blob, filename);
  for (const [k, v] of Object.entries(extraFields)) {
    form.append(k, String(v));
  }
  return form;
}

async function run() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const emails = [
    `doc-student-a-${runId}@test.edu`,
    `doc-student-b-${runId}@test.edu`,
    `doc-admin-${runId}@test.edu`,
  ];
  const password = 'DocTestPassword123!';
  const storedFilesToCleanup = [];
  let usersCreated = false;

  try {
    console.log('=== AI College Companion: Phase 4 PDF & Document Tests ===\n');

    // 1. Unit test: chunk overlap logic directly
    const longSentence = Array.from({ length: 1200 }, (_, i) => `word${i}`).join(' ');
    const unitChunks = chunkSinglePageText(longSentence, {
      chunkSizeTokens: 800,
      overlapTokens: 150,
    });
    assert.ok(unitChunks.length >= 2, 'Should produce multiple chunks for long text');
    const c0Words = new Set(unitChunks[0].chunkText.split(' '));
    const c1Words = unitChunks[1].chunkText.split(' ');
    const sharedOverlap = c1Words.filter((w) => c0Words.has(w));
    assert.ok(sharedOverlap.length > 50, `Expected significant chunk overlap, got ${sharedOverlap.length} words`);
    console.log(`1. Chunk creation & overlap PASSED (${unitChunks.length} chunks, ${sharedOverlap.length} overlapping words)`);

    // Create 2 students and 1 admin user
    const hash = await bcrypt.hash(password, 10);
    await prisma.user.createMany({
      data: [
        { name: 'Student A', email: emails[0], password: hash, role: 'STUDENT' },
        { name: 'Student B', email: emails[1], password: hash, role: 'STUDENT' },
        { name: 'Admin User', email: emails[2], password: hash, role: 'ADMIN' },
      ],
    });
    usersCreated = true;

    const loginAs = async (email) => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      return data.token;
    };

    const tokenA = await loginAs(emails[0]);
    const tokenB = await loginAs(emails[1]);
    const tokenAdmin = await loginAs(emails[2]);

    // 2. Reject invalid file type (.txt)
    const txtRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(Buffer.from('hello world'), 'notes.txt', 'text/plain', {
        category: 'Syllabus',
      }),
    });
    assert.strictEqual(txtRes.status, 400);
    console.log('2. Invalid file type (.txt) rejected (400) PASSED');

    // 3. Reject fake PDF (wrong magic bytes with .pdf extension)
    const fakePdfRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(Buffer.from('NOT A REAL PDF FILE'), 'fake.pdf', 'application/pdf', {
        category: 'Syllabus',
      }),
    });
    assert.strictEqual(fakePdfRes.status, 400);
    console.log('3. Fake PDF signature rejected (400) PASSED');

    // 4. Reject oversized PDF (> 10 MB)
    const oversizedBuffer = Buffer.concat([
      Buffer.from('%PDF-1.4\n'),
      Buffer.alloc(10 * 1024 * 1024 + 1024, 0x20),
    ]);
    const oversizedRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(oversizedBuffer, 'huge.pdf', 'application/pdf', {
        category: 'Other',
      }),
    });
    assert.strictEqual(oversizedRes.status, 413);
    console.log('4. Oversized PDF (>10 MB) rejected (413) PASSED');

    // 5. Multi-page PDF upload, extraction, page tracking, chunking & DB persistence (Student A)
    const multiPagePdf = buildTestPdf([
      'Page one timetable: 5th semester Data Structures examination is scheduled for May 15 2027.',
      'Page two regulations: Minimum attendance requirement for university exams is 75 percent.',
      'Page three placement note: TCS requires minimum 7.0 CGPA and zero standing arrears.',
    ]);
    const uploadRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(multiPagePdf, '../../evil/timetable_2027.pdf', 'application/pdf', {
        category: 'Timetable',
        isCollegeWide: 'true', // student tries to escalate — must stay false!
      }),
    });
    const uploadData = await uploadRes.json();
    assert.strictEqual(uploadRes.status, 201, `Upload failed: ${uploadData.message}`);
    const docA = uploadData.document;
    assert.strictEqual(docA.processingStatus, 'COMPLETED');
    assert.strictEqual(docA.pageCount, 3);
    assert.strictEqual(docA.chunkCount, 3);
    assert.strictEqual(docA.isCollegeWide, false, 'Students cannot publish college-wide PDFs');
    assert.ok(!docA.originalFileName.includes('..'), 'Path traversal characters must be stripped');
    assert.strictEqual(docA.filePath, undefined, 'Private filePath must not be exposed');

    const dbDocA = await prisma.document.findUnique({ where: { id: docA.id } });
    storedFilesToCleanup.push(dbDocA.fileName);
    assert.ok(fs.existsSync(storageService.resolveSafePath(dbDocA.fileName)), 'PDF file must exist on disk');

    // Verify exact page number tracking and NO embeddings generated in Phase 4
    const detailARes = await fetch(`${baseUrl}/documents/${docA.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const detailAData = await detailARes.json();
    assert.strictEqual(detailARes.status, 200);
    assert.strictEqual(detailAData.document.chunks[0].pageNumber, 1);
    assert.ok(detailAData.document.chunks[0].chunkText.includes('May 15 2027'));
    assert.strictEqual(detailAData.document.chunks[1].pageNumber, 2);
    assert.ok(detailAData.document.chunks[1].chunkText.includes('75 percent'));
    assert.strictEqual(detailAData.document.chunks[2].pageNumber, 3);
    assert.ok(detailAData.document.chunks[2].chunkText.includes('7.0 CGPA'));

    // Verify exact 768-dim pgvector embeddings stored by the integrated Phase 5 pipeline
    const embedRows = await prisma.$queryRaw`
      SELECT COUNT(*)::int AS cnt FROM "DocumentChunks" WHERE "documentId" = ${docA.id} AND vector_dims("embedding") = 768
    `;
    assert.strictEqual(embedRows[0].cnt, 3, 'All 3 chunks must have 768-dim pgvector embeddings');
    console.log('5. Multi-page PDF upload, extraction, page accuracy, chunking & 768-dim embeddings (201) PASSED');

    // 6. Duplicate upload rejection (409)
    const dupUploadRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(multiPagePdf, 'timetable_copy.pdf', 'application/pdf', {
        category: 'Timetable',
      }),
    });
    assert.strictEqual(dupUploadRes.status, 409);
    console.log('6. Duplicate PDF upload rejected (409) PASSED');

    // 7. Empty PDF handling (422 + FAILED status recorded)
    const emptyPdf = buildTestPdf(['']);
    const emptyRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(emptyPdf, 'blank.pdf', 'application/pdf', { category: 'Other' }),
    });
    const emptyData = await emptyRes.json();
    assert.strictEqual(emptyRes.status, 422);
    assert.strictEqual(emptyData.document.processingStatus, 'FAILED');
    const dbEmpty = await prisma.document.findUnique({ where: { id: emptyData.document.id } });
    storedFilesToCleanup.push(dbEmpty.fileName);
    console.log('7. Empty PDF handled cleanly (422 + FAILED status) PASSED');

    // 8. Corrupted PDF handling (422 + FAILED status recorded)
    const corruptPdf = Buffer.from('%PDF-1.4\n%%CORRUPT-DATA-NOT-VALID-STRUCTURE\n', 'utf8');
    const corruptRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: makeFormData(corruptPdf, 'corrupted.pdf', 'application/pdf', { category: 'Other' }),
    });
    const corruptData = await corruptRes.json();
    assert.strictEqual(corruptRes.status, 422);
    assert.strictEqual(corruptData.document.processingStatus, 'FAILED');
    const dbCorrupt = await prisma.document.findUnique({ where: { id: corruptData.document.id } });
    storedFilesToCleanup.push(dbCorrupt.fileName);
    console.log('8. Corrupted PDF handled cleanly (422 + FAILED status) PASSED');

    // 9. User ownership isolation (Student B cannot list, view, or delete Student A's PDF)
    const listBRes = await fetch(`${baseUrl}/documents`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const listBData = await listBRes.json();
    assert.strictEqual(listBRes.status, 200);
    assert.ok(!listBData.documents.some((d) => d.id === docA.id), 'Student B must not see Student A docs');

    const getBRes = await fetch(`${baseUrl}/documents/${docA.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(getBRes.status, 403);

    const delBRes = await fetch(`${baseUrl}/documents/${docA.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(delBRes.status, 403);
    console.log('9. Ownership isolation (Student B blocked with 403) PASSED');

    // 10. Admin publishes college-wide PDF -> Student B CAN read, CANNOT delete; Admin CAN delete
    const collegePdf = buildTestPdf(['College-wide circular: Annual Symposium begins August 20 2027.']);
    const adminUpRes = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      body: makeFormData(collegePdf, 'circular_symposium.pdf', 'application/pdf', {
        category: 'Circulars',
        isCollegeWide: 'true',
      }),
    });
    const adminUpData = await adminUpRes.json();
    assert.strictEqual(adminUpRes.status, 201);
    assert.strictEqual(adminUpData.document.isCollegeWide, true);
    const dbCollege = await prisma.document.findUnique({ where: { id: adminUpData.document.id } });
    storedFilesToCleanup.push(dbCollege.fileName);

    const studentReadWide = await fetch(`${baseUrl}/documents/${adminUpData.document.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(studentReadWide.status, 200);

    const studentDelWide = await fetch(`${baseUrl}/documents/${adminUpData.document.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.strictEqual(studentDelWide.status, 403);
    console.log('10. Admin college-wide PDF authorization PASSED');

    // 11. Document deletion cleans DB record, cascades chunks & removes stored PDF from disk
    const delARes = await fetch(`${baseUrl}/documents/${docA.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.strictEqual(delARes.status, 200);
    assert.strictEqual(await prisma.document.findUnique({ where: { id: docA.id } }), null);
    assert.strictEqual(await prisma.documentChunk.count({ where: { documentId: docA.id } }), 0);
    assert.strictEqual(fs.existsSync(storageService.resolveSafePath(dbDocA.fileName)), false);
    console.log('11. Document deletion (DB + cascade chunks + disk file cleanup) PASSED');

    console.log('\nALL PHASE 4 PDF & DOCUMENT TESTS PASSED.');
  } finally {
    if (usersCreated) {
      try {
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
      } catch (cleanupErr) {
        console.error('Cleanup error:', cleanupErr.message);
      }
    }
    for (const fileName of storedFilesToCleanup) {
      await storageService.deleteFile(fileName);
    }
    console.log('Cleaned up temporary test users and stored PDF files.');
    server.close();
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('\nPhase 4 Document Tests FAILED:', err.message);
  process.exit(1);
});
