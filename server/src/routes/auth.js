const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { User, RefreshToken } = require('../models');
const { asyncHandler, validate, HttpError } = require('../middleware/errors');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again later' },
});

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function signAccess(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.accessSecret, { expiresIn: config.accessTtl });
}

// Refresh token rotation: each refresh token is single-use, only its hash is stored
async function issueRefresh(userId) {
  const raw = crypto.randomBytes(48).toString('hex');
  const expires = new Date(Date.now() + config.refreshTtlDays * 24 * 3600 * 1000);
  await RefreshToken.create({ user: userId, token_hash: sha256(raw), expires_at: expires });
  return raw;
}

const publicUser = (u) => ({
  id: u.id,
  full_name: u.full_name,
  email: u.email,
  role: u.role,
  department_id: u.department ? String(u.department) : null,
});

router.post(
  '/register',
  authLimiter,
  [
    body('full_name').trim().isLength({ min: 2, max: 120 }).withMessage('Full name is required (2-120 chars)'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('department_id').optional({ checkFalsy: true }).isMongoId(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { full_name, email, password, department_id } = req.body;
    if (await User.exists({ email })) throw new HttpError(409, 'Email already registered');
    const hash = await bcrypt.hash(String(password), 12); // salted hash
    // Self-registration always creates a student. Staff/admin are created by an admin.
    const user = await User.create({
      full_name,
      email,
      password_hash: hash,
      role: 'student',
      department: department_id || undefined,
    });
    res.status(201).json({ user: publicUser(user), accessToken: signAccess(user), refreshToken: await issueRefresh(user.id) });
  })
);

router.post(
  '/login',
  authLimiter,
  [body('email').isEmail().normalizeEmail(), body('password').notEmpty()],
  validate,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email);
    const password = String(req.body.password);
    const user = await User.findOne({ email }).select('+password_hash');
    const ok = user && user.is_active && (await bcrypt.compare(password, user.password_hash));
    if (!ok) throw new HttpError(401, 'Invalid email or password');
    res.json({ user: publicUser(user), accessToken: signAccess(user), refreshToken: await issueRefresh(user.id) });
  })
);

router.post(
  '/refresh',
  authLimiter,
  [body('refreshToken').notEmpty()],
  validate,
  asyncHandler(async (req, res) => {
    const hash = sha256(String(req.body.refreshToken));
    // Atomic: only one request can consume a valid token
    const token = await RefreshToken.findOneAndUpdate(
      { token_hash: hash, revoked: false, expires_at: { $gt: new Date() } },
      { revoked: true }
    );
    if (!token) {
      // A rotated token being replayed -> revoke every token of that user for safety
      const old = await RefreshToken.findOne({ token_hash: hash });
      if (old && old.revoked) await RefreshToken.updateMany({ user: old.user }, { revoked: true });
      throw new HttpError(401, 'Invalid refresh token');
    }
    const user = await User.findOne({ _id: token.user, is_active: true });
    if (!user) throw new HttpError(401, 'User not found');
    res.json({ accessToken: signAccess(user), refreshToken: await issueRefresh(user.id) });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    if (req.body && req.body.refreshToken) {
      await RefreshToken.updateOne({ token_hash: sha256(String(req.body.refreshToken)) }, { revoked: true });
    }
    res.json({ ok: true });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw new HttpError(404, 'User not found');
    res.json({ user: publicUser(user) });
  })
);

module.exports = router;
