const express = require('express');
const { Booking, Resource, ResourceType, User } = require('../models');
const { asyncHandler } = require('../middleware/errors');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('staff', 'admin'));

const DONE = ['approved', 'completed'];

// Aggregated metrics for charts (MongoDB aggregation pipelines)
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const now = Date.now();
    const days14 = new Date(now - 14 * 864e5);
    const days30 = new Date(now - 30 * 864e5);

    const [bookings, pending, resources, users, byStatus, perDay, topResources, byType, hours] = await Promise.all([
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'pending' }),
      Resource.countDocuments({ is_active: true }),
      User.countDocuments({ is_active: true }),
      Booking.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ]),
      Booking.aggregate([
        { $match: { status: { $in: DONE }, start_time: { $gte: days14 } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$start_time' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, day: '$_id', count: 1 } },
      ]),
      Booking.aggregate([
        { $match: { status: { $in: DONE } } },
        { $group: { _id: '$resource', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $lookup: { from: Resource.collection.name, localField: '_id', foreignField: '_id', as: 'r' } },
        { $unwind: '$r' },
        { $project: { _id: 0, name: '$r.name', count: 1 } },
      ]),
      Booking.aggregate([
        { $match: { status: { $in: DONE } } },
        { $lookup: { from: Resource.collection.name, localField: 'resource', foreignField: '_id', as: 'r' } },
        { $unwind: '$r' },
        { $lookup: { from: ResourceType.collection.name, localField: 'r.resource_type', foreignField: '_id', as: 't' } },
        { $unwind: '$t' },
        { $group: { _id: '$t.name', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $project: { _id: 0, name: '$_id', count: 1 } },
      ]),
      Booking.aggregate([
        { $match: { status: { $in: DONE }, start_time: { $gte: days30 } } },
        { $group: { _id: null, ms: { $sum: { $subtract: ['$end_time', '$start_time'] } } } },
      ]),
    ]);

    res.json({
      totals: { bookings, pending, resources, users },
      byStatus,
      perDay,
      topResources,
      byType,
      bookedHours30d: hours[0] ? Math.round((hours[0].ms / 36e5) * 10) / 10 : 0,
    });
  })
);

module.exports = router;
