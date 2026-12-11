const { Notification, User } = require('../models');
const { sendToUser } = require('./realtime');
const { sendMail } = require('./mailer');

// Persist a notification, push it over WebSocket, and (optionally) email the user
async function notify(userId, title, message, { email = false } = {}) {
  const n = await Notification.create({ user: userId, title, message });
  sendToUser(userId, 'notification', n.toJSON());
  if (email) {
    const u = await User.findById(userId).select('email');
    if (u) sendMail(u.email, title, message).catch((e) => console.error('mail failed', e.message));
  }
  return n;
}

async function notifyRole(roles, title, message) {
  const users = await User.find({ role: { $in: roles }, is_active: true }).select('_id');
  await Promise.all(users.map((u) => notify(u._id, title, message)));
}

module.exports = { notify, notifyRole };
