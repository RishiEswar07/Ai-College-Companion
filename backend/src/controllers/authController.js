const bcrypt = require('bcryptjs');
const { prisma } = require('../config/database');
const { signAccessToken } = require('../utils/jwt');
const { AppError } = require('../middleware/errorMiddleware');
const { safeUserSelect } = require('../middleware/authMiddleware');

const SALT_ROUNDS = 12;

/**
 * POST /api/auth/register
 * Registers a new STUDENT account. Role escalation from request body is never permitted.
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return next(new AppError('An account with this email address already exists.', 409));
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: 'STUDENT',
        studentProfile: {
          create: {},
        },
      },
      select: {
        ...safeUserSelect,
        studentProfile: true,
      },
    });

    const token = signAccessToken(user);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      profile: user.studentProfile,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/auth/login
 * Authenticates both STUDENT and ADMIN accounts.
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const userRecord = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { studentProfile: true },
    });

    if (!userRecord) {
      return next(new AppError('Invalid email or password.', 401));
    }

    const isPasswordValid = await bcrypt.compare(password, userRecord.password);
    if (!isPasswordValid) {
      return next(new AppError('Invalid email or password.', 401));
    }

    const token = signAccessToken(userRecord);

    return res.status(200).json({
      success: true,
      message: 'Signed in successfully.',
      token,
      user: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        createdAt: userRecord.createdAt,
        updatedAt: userRecord.updatedAt,
      },
      profile: userRecord.studentProfile,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/auth/profile
 * Returns the authenticated user's details and student profile (never password).
 */
const getProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        ...safeUserSelect,
        studentProfile: true,
      },
    });

    if (!user) {
      return next(new AppError('Account not found.', 404));
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      profile: user.studentProfile,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/auth/logout
 * Stateless JWT logout acknowledgement so clients can cleanly clear stored sessions.
 */
const logout = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
};

/**
 * GET /api/auth/admin-check
 * Lightweight RBAC verification endpoint restricted to ADMIN accounts.
 */
const adminCheck = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Admin access verified.',
    user: req.user,
  });
};

/**
 * GET /api/auth/admin-stats
 * Returns aggregated non-PII platform metrics strictly for ADMIN accounts.
 */
const getAdminStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalStudents,
      totalAdmins,
      totalDocuments,
      collegeWideDocuments,
      failedDocuments,
      totalChats,
      totalStudyPlans,
      totalPlacementChecks,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.user.count({ where: { role: 'ADMIN' } }),
      prisma.document.count(),
      prisma.document.count({ where: { isCollegeWide: true } }),
      prisma.document.count({ where: { processingStatus: 'FAILED' } }),
      prisma.chat.count(),
      prisma.studyPlan.count(),
      prisma.placementCheck.count(),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalStudents,
        totalAdmins,
        totalDocuments,
        collegeWideDocuments,
        failedDocuments,
        totalChats,
        totalStudyPlans,
        totalPlacementChecks,
      },
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  register,
  login,
  getProfile,
  logout,
  adminCheck,
  getAdminStats,
};
