const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const assert = require('assert');
const { prisma, verifyDatabaseConnection, disconnectDatabase } = require('../src/config/database');
const { geminiConfig } = require('../src/config/gemini');

const DIMENSIONS = geminiConfig.embeddingDimensions;

function buildUnitVector(seedIndex) {
  const vec = new Array(DIMENSIONS).fill(0);
  vec[seedIndex] = 1.0;
  return `[${vec.join(',')}]`;
}

function buildSimilarVector(primaryIndex, secondaryIndex, weight = 0.9) {
  const vec = new Array(DIMENSIONS).fill(0);
  const secondaryWeight = Math.sqrt(1 - weight * weight);
  vec[primaryIndex] = weight;
  vec[secondaryIndex] = secondaryWeight;
  return `[${vec.join(',')}]`;
}

async function runVerification() {
  console.log('=== AI College Companion: Phase 2 Database Verification ===\n');

  // 1. Connection & pgvector check
  const status = await verifyDatabaseConnection();
  console.log(
    '1. Connection status:',
    JSON.stringify({
      connected: status.connected,
      pgvectorEnabled: status.pgvectorEnabled,
      pgvectorVersion: status.pgvectorVersion || null,
      postgresVersion: status.postgresVersion ? status.postgresVersion.split(' ').slice(0, 2).join(' ') : null,
      error: status.error || null,
    })
  );
  if (!status.connected) {
    throw new Error(`PostgreSQL connection failed: ${status.error}`);
  }
  if (!status.pgvectorEnabled) {
    throw new Error('pgvector extension is NOT enabled. Run migrations or install pgvector first.');
  }

  // 2. Verify required tables & HNSW index exist
  const tables = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('Users', 'Documents', 'DocumentChunks', 'Chats', 'Messages', 'StudentProfiles')
    ORDER BY table_name
  `;
  const tableNames = tables.map((t) => t.table_name);
  console.log('2. Verified tables:', tableNames.join(', '));
  assert.strictEqual(tableNames.length, 6, `Expected 6 tables, found ${tableNames.length}`);

  const hnswIndexes = await prisma.$queryRaw`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'DocumentChunks'
      AND indexdef ILIKE '%USING hnsw%'
  `;
  console.log('3. HNSW vector indexes:', hnswIndexes.map((i) => i.indexname).join(', ') || 'NONE');
  assert.ok(hnswIndexes.length > 0, 'Expected HNSW index on DocumentChunks.embedding');

  const testEmail = `phase2-verify-${Date.now()}@example.edu`;
  let createdUser = null;

  try {
    // 3. CREATE & READ across all 6 models
    createdUser = await prisma.user.create({
      data: {
        name: 'Phase 2 Verification User',
        email: testEmail,
        password: 'temporary-verification-hash-not-for-login',
        role: 'STUDENT',
      },
    });
    assert.ok(createdUser.id, 'User ID should be generated');

    const profile = await prisma.studentProfile.create({
      data: {
        userId: createdUser.id,
        department: 'Computer Science',
        graduationYear: 2027,
        cgpa: 8.25,
        currentArrears: 0,
        previousArrears: 0,
        technicalSkills: ['React', 'PostgreSQL'],
        programmingLanguages: ['JavaScript', 'Python'],
      },
    });
    assert.strictEqual(Number(profile.cgpa), 8.25);

    const updatedProfile = await prisma.studentProfile.update({
      where: { id: profile.id },
      data: { cgpa: 8.4 },
    });
    assert.strictEqual(Number(updatedProfile.cgpa), 8.4);

    const document = await prisma.document.create({
      data: {
        userId: createdUser.id,
        fileName: 'verify-timetable.pdf',
        originalFileName: '5th_Sem_Timetable.pdf',
        filePath: 'uploads/verify-timetable.pdf',
        fileHash: `hash-${Date.now()}`,
        category: 'TIMETABLE',
        pageCount: 2,
        processingStatus: 'COMPLETED',
        extractedText: 'Sample verification text for timetable chunking.',
      },
    });

    const chunk1 = await prisma.documentChunk.create({
      data: {
        documentId: document.id,
        chunkText: '5th semester examination starts on May 12, 2027.',
        pageNumber: 1,
        chunkIndex: 0,
        tokenCount: 10,
      },
    });

    const chunk2 = await prisma.documentChunk.create({
      data: {
        documentId: document.id,
        chunkText: 'Minimum attendance required is 75 percent.',
        pageNumber: 2,
        chunkIndex: 1,
        tokenCount: 8,
      },
    });

    // Store 768-dim pgvector embeddings
    const vec1 = buildUnitVector(0);
    const vec2 = buildUnitVector(1);
    await prisma.$executeRaw`
      UPDATE "DocumentChunks" SET "embedding" = ${vec1}::vector WHERE "id" = ${chunk1.id}
    `;
    await prisma.$executeRaw`
      UPDATE "DocumentChunks" SET "embedding" = ${vec2}::vector WHERE "id" = ${chunk2.id}
    `;

    // 4. pgvector cosine similarity search test
    const queryVec = buildSimilarVector(0, 1, 0.96);
    const searchResults = await prisma.$queryRaw`
      SELECT
        dc."id",
        dc."chunkText",
        dc."pageNumber",
        d."originalFileName",
        1 - (dc."embedding" <=> ${queryVec}::vector) AS similarity
      FROM "DocumentChunks" dc
      INNER JOIN "Documents" d ON d."id" = dc."documentId"
      WHERE d."userId" = ${createdUser.id}
        AND dc."embedding" IS NOT NULL
      ORDER BY dc."embedding" <=> ${queryVec}::vector
      LIMIT 2
    `;
    assert.strictEqual(searchResults.length, 2, 'Should retrieve 2 matching chunks');
    assert.strictEqual(searchResults[0].id, chunk1.id, 'Closest vector should rank #1');
    assert.ok(Number(searchResults[0].similarity) > Number(searchResults[1].similarity));
    console.log(
      `4. pgvector cosine similarity PASSED (top=${Number(searchResults[0].similarity).toFixed(4)}, second=${Number(searchResults[1].similarity).toFixed(4)})`
    );

    // 5. Chat & Message CRUD
    const chat = await prisma.chat.create({
      data: {
        userId: createdUser.id,
        title: 'Verification Chat',
        moduleType: 'COLLEGE',
      },
    });

    const userMsg = await prisma.message.create({
      data: {
        chatId: chat.id,
        role: 'USER',
        content: 'When is my 5th semester exam?',
      },
    });
    const assistantMsg = await prisma.message.create({
      data: {
        chatId: chat.id,
        role: 'ASSISTANT',
        content: 'May 12, 2027 (verification record).',
        sources: [{ fileName: document.originalFileName, pageNumber: 1 }],
      },
    });
    assert.ok(userMsg.id && assistantMsg.id);

    const chatWithMessages = await prisma.chat.findUnique({
      where: { id: chat.id },
      include: { messages: true },
    });
    assert.strictEqual(chatWithMessages.messages.length, 2);
    console.log('5. CRUD across all 6 models (Users, StudentProfiles, Documents, DocumentChunks, Chats, Messages) PASSED');

    // 6. Constraint check: duplicate email must fail
    let duplicateBlocked = false;
    try {
      await prisma.user.create({
        data: {
          name: 'Duplicate Test',
          email: testEmail,
          password: 'hash',
        },
      });
    } catch (err) {
      duplicateBlocked = err.code === 'P2002';
    }
    assert.ok(duplicateBlocked, 'Unique email constraint should reject duplicates');
    console.log('6. Unique constraint enforcement PASSED');

    // 7. Constraint check: CGPA > 10 must fail
    let cgpaConstraintBlocked = false;
    try {
      await prisma.studentProfile.update({
        where: { id: profile.id },
        data: { cgpa: 12.5 },
      });
    } catch {
      cgpaConstraintBlocked = true;
    }
    assert.ok(cgpaConstraintBlocked, 'CGPA check constraint (0..10) should reject 12.5');
    console.log('7. Check constraint (CGPA 0..10) PASSED');
  } finally {
    // 8. Cascade delete cleanup
    if (createdUser) {
      await prisma.user.delete({ where: { id: createdUser.id } });
      const remainingDocs = await prisma.document.count({ where: { userId: createdUser.id } });
      const remainingChats = await prisma.chat.count({ where: { userId: createdUser.id } });
      const remainingProfile = await prisma.studentProfile.findUnique({
        where: { userId: createdUser.id },
      });
      assert.strictEqual(remainingDocs, 0);
      assert.strictEqual(remainingChats, 0);
      assert.strictEqual(remainingProfile, null);
      console.log('8. Cascade deletion & cleanup PASSED');
    }
    await disconnectDatabase();
  }

  console.log('\nALL PHASE 2 DATABASE CHECKS PASSED.');
}

runVerification().catch((error) => {
  console.error('\nVerification FAILED:', error.message);
  process.exit(1);
});
