const cron = require('node-cron');
const { Booking } = require('../models');
const { notify } = require('./notify');

// Background job 1: every 5 minutes, remind users of approved bookings starting within 30 minutes
async function sendReminders() {
  const now = new Date();
  const soon = new Date(now.getTime() + 30 * 60 * 1000);
  const list = await Booking.find({
    status: 'approved',
    reminder_sent: false,
    start_time: { $gte: now, $lte: soon },
  }).populate('resource', 'name');

  for (const b of list) {
    const name = b.resource ? b.resource.name : 'your resource';
    await notify(b.user, 'Booking reminder', `Your booking for ${name} starts at ${b.start_time.toLocaleTimeString()}.`, { email: true });
    await Booking.updateOne({ _id: b._id }, { reminder_sent: true });
  }
  return list.length;
}

// Background job 2: hourly, mark finished approved bookings as completed
// and auto-reject pending requests whose start time has already passed
async function housekeeping() {
  const now = new Date();
  await Booking.updateMany({ status: 'approved', end_time: { $lt: now } }, { status: 'completed' });
  await Booking.updateMany(
    { status: 'pending', start_time: { $lt: now } },
    { status: 'rejected', review_note: 'Expired without review' }
  );
}

function start() {
  cron.schedule('*/5 * * * *', () => sendReminders().catch(console.error));
  cron.schedule('0 * * * *', () => housekeeping().catch(console.error));
  console.log('Background jobs scheduled');
}

module.exports = { start, sendReminders, housekeeping };
