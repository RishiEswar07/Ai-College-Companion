const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const chatRoutes = require('./routes/chatRoutes');
const academicRoutes = require('./routes/academicRoutes');
const placementRoutes = require('./routes/placementRoutes');
const regulationRoutes = require('./routes/regulationRoutes');
const profileRoutes = require('./routes/profileRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const { databaseConfig, verifyDatabaseConnection } = require('./config/database');
const { geminiConfig } = require('./config/gemini');

const app = express();

// Trust single reverse proxy hop in production deployments (Render / Railway / Nginx)
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Security HTTP headers
app.use(helmet());

// CORS configuration restricted to configured frontend origin(s)
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS policy'));
    },
    credentials: true,
  })
);

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 250,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.',
  },
});

// Stricter limiter for AI generation endpoints to protect Gemini quota
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI requests. Please wait a few minutes before trying again.',
  },
});

app.use('/api', apiLimiter);

// Request logging & body parsing
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Health check endpoint with live PostgreSQL verification when DATABASE_URL is configured
app.get('/api/health', async (req, res) => {
  const dbStatus = await verifyDatabaseConnection();
  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'AI College Companion API',
    phase: 'production-ready',
    timestamp: new Date().toISOString(),
    config: {
      databaseConfigured: databaseConfig.isConfigured,
      databaseConnected: dbStatus.connected,
      pgvectorEnabled: dbStatus.pgvectorEnabled,
      geminiConfigured: geminiConfig.isConfigured,
    },
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/chat', aiLimiter, chatRoutes);
app.use('/api/academic', aiLimiter, academicRoutes);
app.use('/api/placement', aiLimiter, placementRoutes);
app.use('/api/regulations', aiLimiter, regulationRoutes);
app.use('/api/profile', profileRoutes);

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
