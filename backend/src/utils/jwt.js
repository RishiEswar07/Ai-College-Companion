const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET environment variable must be set and at least 16 characters long.');
  }
  return secret;
}

const JWT_ISSUER = 'ai-college-companion';

function signAccessToken(user) {
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    secret,
    {
      expiresIn,
      issuer: JWT_ISSUER,
    }
  );
}

function verifyAccessToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret, { issuer: JWT_ISSUER });
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  JWT_ISSUER,
};
