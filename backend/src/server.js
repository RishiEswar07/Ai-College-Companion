const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const app = require('./app');
const { disconnectDatabase, verifyDatabaseConnection } = require('./config/database');

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, async () => {
  console.log(`AI College Companion API running on http://localhost:${PORT}`);
  const db = await verifyDatabaseConnection();
  if (db.connected) {
    console.log(
      `PostgreSQL connected | pgvector: ${db.pgvectorEnabled ? `enabled (v${db.pgvectorVersion})` : 'NOT enabled'}`
    );
  } else {
    console.warn(`PostgreSQL not connected: ${db.error}`);
  }
});

const shutdown = async (signal) => {
  console.log(`${signal} received. Shutting down gracefully.`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
};

process.on('unhandledRejection', async (err) => {
  console.error('Unhandled Promise Rejection:', err.message);
  await disconnectDatabase();
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
