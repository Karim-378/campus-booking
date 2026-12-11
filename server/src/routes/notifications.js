const express = require('express');
const { param } = require('express-validator');
const { Notification } = require('../models');
const { asyncHandler, validate } = require('../middleware/errors');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const [data, unread] = await Promise.all([
      Notification.find({ user: req.user.id }).sort({ created_at: -1 }).limit(50),
      Notification.countDocuments({ user: req.user.id, is_read: false }),
    ]);
    res.json({ data, unread });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ user: req.user.id, is_read: false }, { is_read: true });
    res.json({ ok: true });
  })
);

router.patch(
  '/:id/read',
  [param('id').isMongoId()],
  validate,
  asyncHandler(async (req, res) => {
    await Notification.updateOne({ _id: req.params.id, user: req.user.id }, { is_read: true });
    res.json({ ok: true });
  })
);

module.exports = router;
