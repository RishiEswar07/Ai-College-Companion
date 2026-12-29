const { prisma } = require('../config/database');
const { safeUserSelect } = require('../middleware/authMiddleware');
const { AppError } = require('../middleware/errorMiddleware');

const formatProfile = (profile) => {
  if (!profile) return null;
  return {
    ...profile,
    cgpa: profile.cgpa !== null && profile.cgpa !== undefined ? Number(profile.cgpa) : null,
  };
};

/**
 * GET /api/profile
 * Retrieves the authenticated user's profile and StudentProfile record.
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
      return next(new AppError('User account not found.', 404));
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
      profile: formatProfile(user.studentProfile),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/profile
 * Updates the authenticated user's display name and StudentProfile fields.
 * Role, email, and password cannot be changed through this endpoint.
 */
const updateProfile = async (req, res, next) => {
  try {
    const {
      name,
      department,
      graduationYear,
      cgpa,
      currentArrears,
      previousArrears,
      technicalSkills,
      programmingLanguages,
    } = req.body;

    const profileData = {};
    if (department !== undefined) profileData.department = department ? department.trim() : null;
    if (graduationYear !== undefined) {
      profileData.graduationYear =
        graduationYear === '' || graduationYear === null ? null : Number(graduationYear);
    }
    if (cgpa !== undefined) {
      profileData.cgpa = cgpa === '' || cgpa === null ? null : Number(cgpa);
    }
    if (currentArrears !== undefined) profileData.currentArrears = Number(currentArrears);
    if (previousArrears !== undefined) profileData.previousArrears = Number(previousArrears);
    if (technicalSkills !== undefined) profileData.technicalSkills = technicalSkills;
    if (programmingLanguages !== undefined) profileData.programmingLanguages = programmingLanguages;

    const [updatedUser, updatedProfile] = await prisma.$transaction([
      prisma.user.update({
        where: { id: req.user.id },
        data: name !== undefined ? { name: name.trim() } : {},
        select: safeUserSelect,
      }),
      prisma.studentProfile.upsert({
        where: { userId: req.user.id },
        create: {
          userId: req.user.id,
          ...profileData,
        },
        update: profileData,
      }),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: updatedUser,
      profile: formatProfile(updatedProfile),
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getProfile,
  updateProfile,
};
