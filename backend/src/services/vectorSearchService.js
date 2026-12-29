const { Prisma } = require('@prisma/client');
const { prisma } = require('../config/database');
const { getRuntimeConfig } = require('../config/gemini');
const { toPgVectorLiteral } = require('./embeddingService');

const CATEGORY_MAP = {
  SYLLABUS: 'SYLLABUS',
  TIMETABLE: 'TIMETABLE',
  REGULATIONS: 'REGULATIONS',
  PLACEMENT: 'PLACEMENT',
  CIRCULARS: 'CIRCULARS',
  'ACADEMIC MATERIALS': 'ACADEMIC_MATERIALS',
  ACADEMIC_MATERIALS: 'ACADEMIC_MATERIALS',
  OTHER: 'OTHER',
};

function normalizeCategoryFilter(category) {
  if (!category || String(category).trim() === '' || String(category).trim().toLowerCase() === 'all') {
    return null;
  }
  const key = String(category).trim().toUpperCase();
  return CATEGORY_MAP[key] || null;
}

/**
 * Performs pgvector cosine similarity search scoped strictly to documents
 * the authenticated user is authorized to access.
 */
async function searchSimilarChunks({
  queryEmbedding,
  user,
  category = null,
  documentIds = null,
  topK,
  similarityThreshold,
}) {
  const cfg = getRuntimeConfig();
  const limit = Number.isInteger(Number(topK)) && Number(topK) > 0 ? Number(topK) : cfg.topK;
  const threshold =
    similarityThreshold !== undefined && !Number.isNaN(Number(similarityThreshold))
      ? Number(similarityThreshold)
      : cfg.similarityThreshold;

  const vectorLiteral = toPgVectorLiteral(queryEmbedding);
  const normalizedCategory = normalizeCategoryFilter(category);

  // Build strict SQL WHERE conditions safely using Prisma.sql (parameterized, zero SQL injection)
  const conditions = [
    Prisma.sql`d."processingStatus" = 'COMPLETED'`,
    Prisma.sql`dc."embedding" IS NOT NULL`,
  ];

  // Authorization isolation: students see ONLY own docs + college-wide docs
  if (user.role !== 'ADMIN') {
    conditions.push(
      Prisma.sql`(d."userId" = ${user.id} OR d."isCollegeWide" = true)`
    );
  }

  if (normalizedCategory) {
    conditions.push(Prisma.sql`d."category" = ${normalizedCategory}::"DocumentCategory"`);
  }

  if (Array.isArray(documentIds) && documentIds.length > 0) {
    conditions.push(Prisma.sql`d."id" IN (${Prisma.join(documentIds)})`);
  }

  const whereSql = Prisma.join(conditions, ' AND ');

  const rows = await prisma.$queryRaw`
    SELECT
      dc."id",
      dc."documentId",
      dc."chunkText",
      dc."pageNumber",
      dc."chunkIndex",
      d."originalFileName",
      d."category",
      d."isCollegeWide",
      (1 - (dc."embedding" <=> ${vectorLiteral}::vector))::float8 AS "similarity"
    FROM "DocumentChunks" dc
    INNER JOIN "Documents" d ON d."id" = dc."documentId"
    WHERE ${whereSql}
    ORDER BY dc."embedding" <=> ${vectorLiteral}::vector ASC
    LIMIT ${limit}
  `;

  const allScored = rows.map((row) => ({
    ...row,
    similarity: Number(row.similarity),
  }));

  const relevantChunks = allScored.filter((row) => row.similarity >= threshold);

  return {
    chunks: relevantChunks,
    threshold,
    topK: limit,
    highestSimilarity: allScored.length > 0 ? allScored[0].similarity : 0,
    totalCandidates: allScored.length,
  };
}

module.exports = {
  searchSimilarChunks,
  normalizeCategoryFilter,
};
