const express = require('express');
const { body, query: q, param } = require('express-validator');
const { Resource, ResourceType, Amenity, Department, Booking } = require('../models');
const { asyncHandler, validate, HttpError } = require('../middleware/errors');
const { authenticate, authorize } = require('../middleware/auth');
const { upload, storeImage } = require('../services/upload');
const { sanitizeBody, noSqlSanitize, escapeRegex } = require('../utils/sanitize');

const router = express.Router();
router.use(authenticate);

const populateOpts = [
  { path: 'resource_type', select: 'name' },
  { path: 'department', select: 'name' },
  { path: 'amenities', select: 'name' },
];

// Flat shape consumed by the frontend
const shape = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description,
  location: r.location,
  capacity: r.capacity,
  image_url: r.image_url,
  is_active: r.is_active,
  resource_type_id: r.resource_type ? String(r.resource_type._id) : null,
  type_name: r.resource_type ? r.resource_type.name : null,
  department_id: r.department ? String(r.department._id) : null,
  department_name: r.department ? r.department.name : null,
  amenities: (r.amenities || []).map((a) => a.name),
  created_at: r.created_at,
});

const parseAmenityIds = (raw) =>
  (Array.isArray(raw) ? raw : String(raw || '').split(','))
    .map((s) => String(s).trim())
    .filter((s) => /^[a-f\d]{24}$/i.test(s));

// List with server-side pagination + multi-criteria filtering + optional availability window
router.get(
  '/',
  [
    q('page').optional().isInt({ min: 1 }).toInt(),
    q('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
    q('type').optional().isMongoId(),
    q('department').optional().isMongoId(),
    q('minCapacity').optional().isInt({ min: 1 }).toInt(),
    q('start').optional().isISO8601(),
    q('end').optional().isISO8601(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const page = req.query.page || 1;
    const limit = req.query.limit || 9;
    const filter = { is_active: true };

    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ name: rx }, { location: rx }];
    }
    if (req.query.type) filter.resource_type = req.query.type;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.minCapacity) filter.capacity = { $gte: req.query.minCapacity };
    if (req.query.start && req.query.end) {
      // Exclude resources that have an overlapping pending/approved booking
      const busy = await Booking.distinct('resource', {
        status: { $in: ['pending', 'approved'] },
        start_time: { $lt: new Date(req.query.end) },
        end_time: { $gt: new Date(req.query.start) },
      });
      filter._id = { $nin: busy };
    }

    const [total, rows] = await Promise.all([
      Resource.countDocuments(filter),
      Resource.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).populate(populateOpts),
    ]);
    res.json({ data: rows.map(shape), page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

router.get(
  '/meta',
  asyncHandler(async (req, res) => {
    const [types, amenities, departments] = await Promise.all([
      ResourceType.find().sort({ name: 1 }),
      Amenity.find().sort({ name: 1 }),
      Department.find().sort({ name: 1 }),
    ]);
    res.json({ types, amenities, departments });
  })
);

router.get(
  '/:id',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const r = await Resource.findById(req.params.id).populate(populateOpts);
    if (!r) throw new HttpError(404, 'Resource not found');
    res.json(shape(r));
  })
);

// Bookings of a resource in a range -> used by the calendar
router.get(
  '/:id/bookings',
  [param('id').isMongoId(), q('from').optional().isISO8601(), q('to').optional().isISO8601()],
  validate,
  asyncHandler(async (req, res) => {
    const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 7 * 864e5);
    const to = req.query.to ? new Date(req.query.to) : new Date(Date.now() + 30 * 864e5);
    const rows = await Booking.find({
      resource: req.params.id,
      status: { $in: ['pending', 'approved'] },
      start_time: { $lt: to },
      end_time: { $gt: from },
    })
      .sort({ start_time: 1 })
      .populate('user', 'full_name');
    res.json(
      rows.map((b) => ({
        id: b.id,
        start_time: b.start_time,
        end_time: b.end_time,
        status: b.status,
        full_name: b.user ? b.user.full_name : '',
      }))
    );
  })
);

const resourceRules = [
  body('name').trim().isLength({ min: 2, max: 160 }),
  body('resource_type_id').isMongoId(),
  body('capacity').isInt({ min: 1 }).toInt(),
  body('location').optional({ nullable: true }).isLength({ max: 160 }),
  body('department_id').optional({ checkFalsy: true }).isMongoId(),
];

// Admin: create (multipart so an image can be uploaded to cloud storage).
// sanitizeBody/noSqlSanitize run AFTER multer because multer is what parses multipart fields.
router.post(
  '/',
  authorize('admin'),
  upload.single('image'),
  sanitizeBody,
  noSqlSanitize,
  resourceRules,
  validate,
  asyncHandler(async (req, res) => {
    const image = req.file ? await storeImage(req.file) : undefined;
    const { name, description, location, capacity, resource_type_id, department_id } = req.body;
    const doc = await Resource.create({
      name,
      description: description || undefined,
      location: location || undefined,
      capacity,
      resource_type: resource_type_id,
      department: department_id || undefined,
      image_url: image,
      amenities: parseAmenityIds(req.body.amenity_ids),
    });
    await doc.populate(populateOpts);
    res.status(201).json(shape(doc));
  })
);

router.put(
  '/:id',
  authorize('admin'),
  upload.single('image'),
  sanitizeBody,
  noSqlSanitize,
  [param('id').isMongoId(), ...resourceRules],
  validate,
  asyncHandler(async (req, res) => {
    const doc = await Resource.findById(req.params.id);
    if (!doc) throw new HttpError(404, 'Resource not found');
    const { name, description, location, capacity, resource_type_id, department_id, is_active } = req.body;
    doc.set({
      name,
      description: description || '',
      location: location || '',
      capacity,
      resource_type: resource_type_id,
      department: department_id || null,
    });
    if (is_active !== undefined) doc.is_active = String(is_active) === 'true';
    if (req.file) doc.image_url = await storeImage(req.file);
    if (req.body.amenity_ids !== undefined) doc.amenities = parseAmenityIds(req.body.amenity_ids);
    await doc.save();
    await doc.populate(populateOpts);
    res.json(shape(doc));
  })
);

router.delete(
  '/:id',
  authorize('admin'),
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    // Soft delete keeps booking history intact
    const r = await Resource.findByIdAndUpdate(req.params.id, { is_active: false });
    if (!r) throw new HttpError(404, 'Resource not found');
    res.status(204).end();
  })
);

module.exports = router;
