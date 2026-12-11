const express = require('express');
const bcrypt = require('bcryptjs');
const { body, query: q, param } = require('express-validator');
const { User, ROLES } = require('../models');
const { asyncHandler, validate, HttpError } = require('../middleware/errors');
const { authenticate, authorize } = require('../middleware/auth');
const { escapeRegex } = require('../utils/sanitize');

const router = express.Router();
router.use(authenticate, authorize('admin'));

router.get(
  '/',
  [q('page').optional().isInt({ min: 1 }).toInt(), q('limit').optional().isInt({ min: 1, max: 50 }).toInt(), q('role').optional().isIn(ROLES)],
  validate,
  asyncHandler(async (req, res) => {
    const page = req.query.page || 1;
    const limit = req.query.limit || 10;
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ full_name: rx }, { email: rx }];
    }
    const [total, rows] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).populate('department', 'name'),
    ]);
    res.json({
      data: rows.map((u) => ({
        id: u.id,
        full_name: u.full_name,
        email: u.email,
        role: u.role,
        is_active: u.is_active,
        created_at: u.created_at,
        department_name: u.department ? u.department.name : null,
      })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

router.post(
  '/',
  [
    body('full_name').trim().isLength({ min: 2 }),
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 8 }),
    body('role').isIn(ROLES),
    body('department_id').optional({ checkFalsy: true }).isMongoId(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { full_name, email, password, role, department_id } = req.body;
    if (await User.exists({ email })) throw new HttpError(409, 'Email already registered');
    const u = await User.create({
      full_name,
      email,
      password_hash: await bcrypt.hash(String(password), 12),
      role,
      department: department_id || undefined,
    });
    res.status(201).json({ id: u.id, full_name: u.full_name, email: u.email, role: u.role, is_active: u.is_active });
  })
);

router.patch(
  '/:id',
  [param('id').isMongoId(), body('role').optional().isIn(ROLES), body('is_active').optional().isBoolean()],
  validate,
  asyncHandler(async (req, res) => {
    if (req.params.id === String(req.user.id)) throw new HttpError(400, 'You cannot modify your own account here');
    const update = {};
    if (req.body.role) update.role = req.body.role;
    if (req.body.is_active !== undefined) update.is_active = req.body.is_active === true || req.body.is_active === 'true';
    const u = await User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!u) throw new HttpError(404, 'User not found');
    res.json({ id: u.id, full_name: u.full_name, email: u.email, role: u.role, is_active: u.is_active });
  })
);

module.exports = router;
