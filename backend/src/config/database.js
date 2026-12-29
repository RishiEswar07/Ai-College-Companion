const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;

const isDatabaseConfigured = Boolean(process.env.DATABASE_URL);

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Verify live connectivity to PostgreSQL and check whether the pgvector extension is enabled.
 */
async function verifyDatabaseConnection() {
  if (!process.env.DATABASE_URL) {
    return {
      connected: false,
      pgvectorEnabled: false,
      error: 'DATABASE_URL environment variable is not set.',
    };
  }

  try {
    const versionRows = await prisma.$queryRaw`SELECT version() AS version`;
    const vectorRows = await prisma.$queryRaw`
      SELECT extversion FROM pg_extension WHERE extname = 'vector'
    `;

    return {
      connected: true,
      postgresVersion: versionRows[0]?.version || 'unknown',
      pgvectorEnabled: vectorRows.length > 0,
      pgvectorVersion: vectorRows[0]?.extversion || null,
    };
  } catch (error) {
    return {
      connected: false,
      pgvectorEnabled: false,
      error: error.message,
    };
  }
}

async function disconnectDatabase() {
  await prisma.$disconnect();
}

const databaseConfig = {
  url: process.env.DATABASE_URL || '',
  isConfigured: isDatabaseConfigured,
};

module.exports = {
  prisma,
  databaseConfig,
  verifyDatabaseConnection,
  disconnectDatabase,
};
