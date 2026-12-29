const { prisma } = require('../config/database');
const { verifyAccessToken } = require('../utils/jwt');
const { AppError } = require('./errorMiddleware');

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
};

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
};

/**
 * Verifies the JWT access token and attaches the fresh safe user object to req.user.
 */
const protect = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Your session has expired. Please sign in again.', 401));
      }
      return next(new AppError('Invalid authentication token.', 401));
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: safeUserSelect,
    });

    if (!user) {
      return next(new AppError('Account associated with this token no longer exists.', 401));
    }

    req.user = user;
    req.token = token;
    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Role-based authorization middleware. Use after `protect`.
 */
const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required. Please sign in.', 401));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new AppError('Access denied. You do not have permission to perform this action.', 403));
  }
  return next();
};

module.exports = {
  protect,
  authorize,
  safeUserSelect,
};
