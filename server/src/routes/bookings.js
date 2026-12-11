const express = require('express');
const { body, query: q, param } = require('express-validator');
const { Booking, Resource, User, AuditLog, BOOKING_STATUSES } = require('../models');
const { asyncHandler, validate, HttpError } = require('../middleware/errors');
const { authenticate, authorize } = require('../middleware/auth');
const { notify, notifyRole } = require('../services/notify');
const { escapeRegex } = require('../utils/sanitize');

const router = express.Router();
router.use(authenticate);

const ACTIVE = ['pending', 'approved'];

const populateOpts = [
  { path: 'resource', select: 'name location resource_type', populate: { path: 'resource_type', select: 'name' } },
  { path: 'user', select: 'full_name email' },
];

// Flat shape consumed by the frontend
const shape = (b) => ({
  id: b.id,
  resource_id: b.resource ? b.resource.id : null,
  user_id: b.user ? b.user.id : null,
  start_time: b.start_time,
  end_time: b.end_time,
  purpose: b.purpose,
  status: b.status,
  review_note: b.review_note,
  created_at: b.created_at,
  resource_name: b.resource ? b.resource.name : null,
  location: b.resource ? b.resource.location : null,
  type_name: b.resource && b.resource.resource_type ? b.resource.resource_type.name : null,
  user_name: b.user ? b.user.full_name : null,
  user_email: b.user ? b.user.email : null,
});

async function paginate(filter, req, defaultLimit, sort) {
  const page = req.query.page || 1;
  const limit = req.query.limit || defaultLimit;
  const [total, rows] = await Promise.all([
    Booking.countDocuments(filter),
    Booking.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate(populateOpts),
  ]);
  return { data: rows.map(shape), page, limit, total, totalPages: Math.ceil(total / limit) };
}

const pageRules = [q('page').optional().isInt({ min: 1 }).toInt(), q('limit').optional().isInt({ min: 1, max: 50 }).toInt()];

/**
 * Create booking (student, staff, admin).
 * MongoDB has no row locks, and standalone servers have no transactions, so double-booking
 * is prevented with "insert, then verify": after inserting we look for an overlapping booking with a
 * smaller _id. If one exists, this request lost the race and removes itself (409). Because _id values
 * are totally ordered, exactly one of two concurrent requests survives - even across several server instances.
 */
router.post(
  '/',
  [
    body('resource_id').isMongoId(),
    body('start_time').isISO8601().withMessage('start_time must be ISO date'),
    body('end_time').isISO8601().withMessage('end_time must be ISO date'),
    body('purpose').optional({ nullable: true }).isLength({ max: 255 }),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { resource_id, start_time, end_time, purpose } = req.body;
    const start = new Date(start_time);
    const end = new Date(end_time);
    if (end <= start) throw new HttpError(422, 'End time must be after start time');
    if (start < new Date()) throw new HttpError(422, 'Cannot book in the past');
    if ((end - start) / 36e5 > 4) throw new HttpError(422, 'Maximum booking length is 4 hours');

    const resource = await Resource.findOne({ _id: resource_id, is_active: true }).select('name');
    if (!resource) throw new HttpError(404, 'Resource not found');

    const overlap = { resource: resource._id, status: { $in: ACTIVE }, start_time: { $lt: end }, end_time: { $gt: start } };
    const conflict = new HttpError(409, 'This resource is already booked for the selected time');
    if (await Booking.exists(overlap)) throw conflict;

    const booking = await Booking.create({
      resource: resource._id,
      user: req.user.id,
      start_time: start,
      end_time: end,
      purpose: purpose || undefined,
    });
    if (await Booking.exists({ ...overlap, _id: { $lt: booking._id } })) {
      await Booking.deleteOne({ _id: booking._id });
      throw conflict;
    }

    await booking.populate(populateOpts);
    notifyRole(['staff', 'admin'], 'New booking request', `A new request for ${resource.name} is waiting for review.`).catch(console.error);
    res.status(201).json(shape(booking));
  })
);

// My bookings (paginated, filter by status)
router.get(
  '/mine',
  [...pageRules, q('status').optional().isIn(BOOKING_STATUSES)],
  validate,
  asyncHandler(async (req, res) => {
    const filter = { user: req.user.id };
    if (req.query.status) filter.status = req.query.status;
    res.json(await paginate(filter, req, 10, { start_time: -1 }));
  })
);

// Staff/Admin: all bookings, filterable (status, resource, date range, search)
router.get(
  '/',
  authorize('staff', 'admin'),
  [
    ...pageRules,
    q('status').optional().isIn(BOOKING_STATUSES),
    q('resource').optional().isMongoId(),
    q('from').optional().isISO8601(),
    q('to').optional().isISO8601(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.resource) filter.resource = req.query.resource;
    if (req.query.from || req.query.to) {
      filter.start_time = {};
      if (req.query.from) filter.start_time.$gte = new Date(req.query.from);
      if (req.query.to) filter.start_time.$lte = new Date(req.query.to);
    }
    if (req.query.search) {
      const rx = new RegExp(escapeRegex(req.query.search), 'i');
      const [users, resources] = await Promise.all([
        User.distinct('_id', { full_name: rx }),
        Resource.distinct('_id', { name: rx }),
      ]);
      filter.$or = [{ user: { $in: users } }, { resource: { $in: resources } }];
    }
    res.json(await paginate(filter, req, 10, { created_at: -1 }));
  })
);

// Staff/Admin: approve or reject
router.patch(
  '/:id/review',
  authorize('staff', 'admin'),
  [param('id').isMongoId(), body('decision').isIn(['approved', 'rejected']), body('note').optional().isLength({ max: 255 })],
  validate,
  asyncHandler(async (req, res) => {
    const b = await Booking.findById(req.params.id).populate(populateOpts);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.status !== 'pending') throw new HttpError(409, 'Only pending bookings can be reviewed');

    // Atomic: matches only while still pending, so two reviewers cannot both decide
    const result = await Booking.updateOne(
      { _id: b._id, status: 'pending' },
      { status: req.body.decision, reviewed_by: req.user.id, review_note: req.body.note || null }
    );
    if (result.matchedCount === 0) throw new HttpError(409, 'Only pending bookings can be reviewed');

    await AuditLog.create({ user: req.user.id, action: `booking.${req.body.decision}`, entity: 'booking', entity_id: String(b._id) });
    if (b.user) {
      await notify(
        b.user.id,
        `Booking ${req.body.decision}`,
        `Your booking for ${b.resource ? b.resource.name : 'a resource'} was ${req.body.decision}.${req.body.note ? ' Note: ' + req.body.note : ''}`,
        { email: true }
      );
    }
    res.json({ id: b.id, status: req.body.decision });
  })
);

// Cancel: owner (own booking) or staff/admin
router.patch(
  '/:id/cancel',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    const b = await Booking.findById(req.params.id);
    if (!b) throw new HttpError(404, 'Booking not found');
    const privileged = ['staff', 'admin'].includes(req.user.role);
    if (String(b.user) !== String(req.user.id) && !privileged) throw new HttpError(403, 'You can only cancel your own bookings');
    if (!ACTIVE.includes(b.status)) throw new HttpError(409, 'Booking cannot be cancelled');
    await Booking.updateOne({ _id: b._id }, { status: 'cancelled' });
    res.json({ id: b.id, status: 'cancelled' });
  })
);

module.exports = router;
