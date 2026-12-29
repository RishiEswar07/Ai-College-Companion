const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const assert = require('assert');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { prisma, disconnectDatabase } = require('../src/config/database');
const storageService = require('../src/services/storageService');
const { generateEmbedding } = require('../src/services/embeddingService');
const { searchSimilarChunks } = require('../src/services/vectorSearchService');
const { NO_CONTEXT_MESSAGE } = require('../src/services/ragService');

function buildTestPdf(pageTexts = []) {
  const escapePdfText = (s) =>
    String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = [];
  for (const rawText of pageTexts) {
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

function makeFormData(buffer, filename, extraFields = {}) {
  const form = new FormData();
  const blob = new Blob([buffer], { type: 'application/pdf' });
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
    `rag-student-a-${runId}@test.edu`,
    `rag-student-b-${runId}@test.edu`,
    `rag-admin-${runId}@test.edu`,
  ];
  const password = 'RagTestPassword123!';
  const storedFiles = [];
  let usersCreated = false;

  try {
    console.log('=== AI College Companion: Phase 5 Live Gemini + pgvector RAG Tests ===\n');

    // 1. Live Gemini embedding generation + 768-dim validation
    const sampleVec = await generateEmbedding('5th semester examination schedule timetable', 'RETRIEVAL_QUERY');
    assert.strictEqual(sampleVec.length, 768, `Expected 768 dims, got ${sampleVec.length}`);
    console.log(`1. Live Gemini API + gemini-embedding-001 (768 dims) PASSED`);

    // 2. Unauthorized API access
    const unauthAsk = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'When is my exam?' }),
    });
    assert.strictEqual(unauthAsk.status, 401);
    console.log('2. Unauthorized /api/chat/ask blocked (401) PASSED');

    // Provision 2 students + 1 admin
    const hash = await bcrypt.hash(password, 10);
    await prisma.user.createMany({
      data: [
        { name: 'RAG Student A', email: emails[0], password: hash, role: 'STUDENT' },
        { name: 'RAG Student B', email: emails[1], password: hash, role: 'STUDENT' },
        { name: 'RAG Admin', email: emails[2], password: hash, role: 'ADMIN' },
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
      return { token: data.token, user: data.user };
    };

    const userA = await loginAs(emails[0]);
    const userB = await loginAs(emails[1]);
    const admin = await loginAs(emails[2]);

    // 3. Student A uploads a private 2-page PDF -> real 768-dim embeddings stored in Supabase pgvector
    const privatePdf = buildTestPdf([
      'Private Student A Examination Timetable: The 5th semester Data Structures examination will be conducted on May 15, 2027 at 9:30 AM in Hall B-204.',
      'Academic Attendance Regulation: Every student must maintain a minimum of 75 percent attendance in each subject to be eligible for end-semester university examinations.',
    ]);

    const upA = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: makeFormData(privatePdf, 'studentA_timetable_2027.pdf', { category: 'Timetable' }),
    });
    const upAData = await upA.json();
    assert.strictEqual(upA.status, 201, `Student A upload failed: ${upAData.message}`);
    assert.strictEqual(upAData.embedding.dimensions, 768);
    assert.strictEqual(upAData.embedding.embeddedCount, 2);

    const dbDocA = await prisma.document.findUnique({ where: { id: upAData.document.id } });
    storedFiles.push(dbDocA.fileName);

    // Verify exact pgvector storage dimensions in Supabase
    const dimsRows = await prisma.$queryRaw`
      SELECT vector_dims("embedding") AS dims
      FROM "DocumentChunks"
      WHERE "documentId" = ${dbDocA.id}
      ORDER BY "chunkIndex" ASC
    `;
    assert.strictEqual(dimsRows.length, 2);
    assert.strictEqual(dimsRows[0].dims, 768);
    assert.strictEqual(dimsRows[1].dims, 768);
    console.log('3. PDF upload + real 768-dim vector storage in Supabase pgvector PASSED');

    // 4. Direct vector search: top-K retrieval + similarity threshold filtering
    const examVec = await generateEmbedding('When is the 5th semester Data Structures exam?', 'RETRIEVAL_QUERY');
    const searchOk = await searchSimilarChunks({
      queryEmbedding: examVec,
      user: userA.user,
      topK: 6,
      similarityThreshold: 0.4,
    });
    assert.ok(searchOk.chunks.length >= 1, 'Expected at least 1 relevant chunk');
    assert.strictEqual(searchOk.chunks[0].pageNumber, 1, 'Page 1 exam chunk should rank #1');
    assert.strictEqual(searchOk.topK, 6);

    const searchHighThreshold = await searchSimilarChunks({
      queryEmbedding: examVec,
      user: userA.user,
      topK: 6,
      similarityThreshold: 0.9999,
    });
    assert.strictEqual(searchHighThreshold.chunks.length, 0, 'Ultra-high threshold must filter out matches');
    console.log(
      `4. pgvector cosine search (topK=6, topScore=${searchOk.highestSimilarity.toFixed(4)}) + threshold filter PASSED`
    );

    // 5. Grounded RAG answer with exact source & page 1 reference
    const ask1 = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        question: 'When and where is my 5th semester Data Structures examination?',
        category: 'Timetable',
      }),
    });
    const ask1Data = await ask1.json();
    assert.strictEqual(ask1.status, 200, `ask1 failed: ${ask1Data.message}`);
    assert.strictEqual(ask1Data.grounded, true);
    assert.ok(/May 15/i.test(ask1Data.assistantMessage.content), `Expected May 15 in answer: ${ask1Data.assistantMessage.content}`);
    assert.ok(ask1Data.sources.some((s) => s.fileName === 'studentA_timetable_2027.pdf' && s.pageNumber === 1));
    console.log('5. Grounded Gemini RAG answer + accurate source & page 1 reference PASSED');

    // 6. Follow-up question on page 2 inside same conversation
    const chatIdA = ask1Data.chat.id;
    const ask2 = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        chatId: chatIdA,
        question: 'What minimum attendance percentage is required to be eligible for exams?',
      }),
    });
    const ask2Data = await ask2.json();
    assert.strictEqual(ask2.status, 200);
    assert.ok(/75/.test(ask2Data.assistantMessage.content), `Expected 75 in answer: ${ask2Data.assistantMessage.content}`);
    assert.ok(ask2Data.sources.some((s) => s.pageNumber === 2));
    console.log('6. Follow-up RAG answer citing exact page 2 PASSED');

    // 7. No-context rejection (unrelated question)
    const askNoCtx = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        question: 'What is the recipe for baking a chocolate sourdough cake?',
      }),
    });
    const askNoCtxData = await askNoCtx.json();
    assert.strictEqual(askNoCtx.status, 200);
    assert.strictEqual(askNoCtxData.grounded, false);
    assert.strictEqual(askNoCtxData.assistantMessage.content, NO_CONTEXT_MESSAGE);
    assert.strictEqual(askNoCtxData.sources.length, 0);
    console.log('7. No-context rejection (exact fallback, 0 citations) PASSED');

    // 8. User document isolation: Student B CANNOT retrieve Student A's private PDF
    const askIso = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userB.token}`,
      },
      body: JSON.stringify({
        question: 'When and where is the 5th semester Data Structures examination in Hall B-204?',
      }),
    });
    const askIsoData = await askIso.json();
    assert.strictEqual(askIso.status, 200);
    assert.strictEqual(askIsoData.grounded, false);
    assert.strictEqual(askIsoData.assistantMessage.content, NO_CONTEXT_MESSAGE);
    console.log('8. Cross-user document isolation in RAG retrieval PASSED');

    // 9. Admin publishes college-wide PDF -> Student B CAN query it via RAG
    const widePdf = buildTestPdf([
      'Official College Circular: The Annual AI Innovation Hackathon will be hosted on September 22, 2027 in the Main Auditorium.',
    ]);
    const upWide = await fetch(`${baseUrl}/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}` },
      body: makeFormData(widePdf, 'hackathon_circular_2027.pdf', {
        category: 'Circulars',
        isCollegeWide: 'true',
      }),
    });
    const upWideData = await upWide.json();
    assert.strictEqual(upWide.status, 201, `Admin upload failed: ${upWideData.message}`);
    const dbWide = await prisma.document.findUnique({ where: { id: upWideData.document.id } });
    storedFiles.push(dbWide.fileName);

    const askWide = await fetch(`${baseUrl}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userB.token}`,
      },
      body: JSON.stringify({
        question: 'When and where is the Annual AI Innovation Hackathon?',
        category: 'Circulars',
      }),
    });
    const askWideData = await askWide.json();
    assert.strictEqual(askWide.status, 200);
    assert.strictEqual(askWideData.grounded, true);
    assert.ok(/September 22/i.test(askWideData.assistantMessage.content));
    assert.ok(askWideData.sources.some((s) => s.fileName === 'hackathon_circular_2027.pdf' && s.pageNumber === 1));
    console.log('9. College-wide document RAG access for Student B PASSED');

    // 10. Persistent chat history + cross-user chat protection + deletion
    const histRes = await fetch(`${baseUrl}/chat/history`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const histData = await histRes.json();
    assert.strictEqual(histRes.status, 200);
    assert.ok(histData.chats.some((c) => c.id === chatIdA && c.messageCount === 4));

    const chatDetailA = await fetch(`${baseUrl}/chat/${chatIdA}`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const chatDetailData = await chatDetailA.json();
    assert.strictEqual(chatDetailA.status, 200);
    assert.strictEqual(chatDetailData.chat.messages.length, 4);
    assert.ok(Array.isArray(chatDetailData.chat.messages[1].sources));

    const stealChat = await fetch(`${baseUrl}/chat/${chatIdA}`, {
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.strictEqual(stealChat.status, 403);

    const delOtherChat = await fetch(`${baseUrl}/chat/${chatIdA}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.strictEqual(delOtherChat.status, 403);

    const delOwnChat = await fetch(`${baseUrl}/chat/${chatIdA}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.strictEqual(delOwnChat.status, 200);
    console.log('10. Chat history persistence, cross-user protection (403), and delete PASSED');

    console.log('\nALL PHASE 5 LIVE GEMINI + PGVECTOR RAG TESTS PASSED.');
  } finally {
    if (usersCreated) {
      try {
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
      } catch (e) {
        console.error('Cleanup error:', e.message);
      }
    }
    for (const f of storedFiles) {
      await storageService.deleteFile(f);
    }
    console.log('Cleaned up temporary test users, chats, documents, and stored PDF files.');
    server.close();
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('\nPhase 5 RAG Tests FAILED:', err.message);
  process.exit(1);
});
