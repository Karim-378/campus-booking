const bcrypt = require('bcryptjs');
const { connect, disconnect } = require('./connect');
const migrate = require('./migrate');
const { Department, User, ResourceType, Amenity, Resource, Booking } = require('../models');

const DEMO_PASSWORD = 'Password123!';

const upsertByName = (Model, name) =>
  Model.findOneAndUpdate({ name }, { $set: { name } }, { upsert: true, new: true });

// Idempotent: safe to run many times (users/lookups are upserted, demo resources/bookings only if empty)
async function seed() {
  await connect();
  await migrate();
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const depIds = {};
  for (const d of ['Computer Science', 'Engineering', 'Business', 'Medicine']) {
    depIds[d] = (await upsertByName(Department, d))._id;
  }

  const users = [
    ['Admin User', 'admin@campus.edu', 'admin', 'Computer Science'],
    ['Staff Reviewer', 'staff@campus.edu', 'staff', 'Computer Science'],
    ['Staff Engineering', 'staff2@campus.edu', 'staff', 'Engineering'],
    ['Student Demo', 'student@campus.edu', 'student', 'Computer Science'],
    ['Sara Ahmed', 'sara@campus.edu', 'student', 'Engineering'],
    ['Omar Hassan', 'omar@campus.edu', 'student', 'Business'],
    ['Mona Ali', 'mona@campus.edu', 'student', 'Medicine'],
  ];
  const userIds = {};
  for (const [full_name, email, role, dep] of users) {
    const u = await User.findOneAndUpdate(
      { email },
      { $set: { full_name, role, department: depIds[dep] }, $setOnInsert: { password_hash: hash, is_active: true } },
      { upsert: true, new: true }
    );
    userIds[email] = u._id;
  }

  const typeIds = {};
  for (const t of ['Study Room', 'Lab Computer', 'Lecture Hall', 'Equipment']) {
    typeIds[t] = (await upsertByName(ResourceType, t))._id;
  }

  const amIds = {};
  for (const a of ['Projector', 'Whiteboard', 'Wi-Fi', 'Air Conditioning', 'GPU', 'Power Outlets', 'Video Conferencing']) {
    amIds[a] = (await upsertByName(Amenity, a))._id;
  }

  if ((await Resource.countDocuments()) === 0) {
    const resources = [
      ['Study Room A1', 'Quiet room for small groups', 'Library, Floor 1', 6, 'Study Room', 'Computer Science', ['Whiteboard', 'Wi-Fi', 'Power Outlets']],
      ['Study Room A2', 'Group study with a screen', 'Library, Floor 1', 8, 'Study Room', 'Computer Science', ['Projector', 'Whiteboard', 'Wi-Fi']],
      ['Study Room B1', 'Silent individual pod', 'Library, Floor 2', 2, 'Study Room', 'Business', ['Wi-Fi', 'Power Outlets']],
      ['Study Room B2', 'Large collaboration room', 'Library, Floor 2', 12, 'Study Room', 'Engineering', ['Projector', 'Whiteboard', 'Video Conferencing']],
      ['Lab PC 01', 'High-performance workstation', 'CS Lab 1', 1, 'Lab Computer', 'Computer Science', ['GPU', 'Wi-Fi', 'Air Conditioning']],
      ['Lab PC 02', 'High-performance workstation', 'CS Lab 1', 1, 'Lab Computer', 'Computer Science', ['GPU', 'Wi-Fi', 'Air Conditioning']],
      ['Lab PC 03', 'Standard workstation', 'CS Lab 2', 1, 'Lab Computer', 'Computer Science', ['Wi-Fi', 'Air Conditioning']],
      ['Engineering Lab Bench 1', 'Electronics bench', 'Eng Building, Room 12', 4, 'Equipment', 'Engineering', ['Power Outlets']],
      ['Lecture Hall 101', 'Large hall', 'Main Building', 120, 'Lecture Hall', 'Business', ['Projector', 'Air Conditioning', 'Video Conferencing']],
      ['Lecture Hall 202', 'Medium hall', 'Main Building', 60, 'Lecture Hall', 'Medicine', ['Projector', 'Air Conditioning']],
    ];
    for (const [name, description, location, capacity, type, dep, ams] of resources) {
      await Resource.create({
        name, description, location, capacity,
        resource_type: typeIds[type],
        department: depIds[dep],
        amenities: ams.map((a) => amIds[a]),
      });
    }

    // Demo bookings from 10 days ago to 10 days ahead so the dashboard has data
    const students = ['student@campus.edu', 'sara@campus.edu', 'omar@campus.edu', 'mona@campus.edu'].map((e) => userIds[e]);
    const resIds = (await Resource.find().sort({ name: 1 }).select('_id')).map((r) => r._id);
    const future = ['approved', 'pending', 'approved', 'pending', 'rejected'];
    const past = ['completed', 'completed', 'rejected', 'completed', 'cancelled'];
    let n = 0;
    for (let dayOffset = -10; dayOffset <= 10; dayOffset++) {
      for (let k = 0; k < 2; k++) {
        const resource = resIds[(n * 3 + k) % resIds.length];
        const start = new Date();
        start.setDate(start.getDate() + dayOffset);
        start.setHours(9 + ((n + k) % 7), 0, 0, 0);
        const end = new Date(start.getTime() + 60 * 60 * 1000);
        const options = dayOffset < 0 ? past : future;
        const status = options[n % options.length];
        const clash = await Booking.exists({
          resource, status: { $in: ['pending', 'approved'] }, start_time: { $lt: end }, end_time: { $gt: start },
        });
        if (!clash) {
          await Booking.create({
            resource,
            user: students[n % students.length],
            start_time: start,
            end_time: end,
            purpose: 'Project work session',
            status,
            reviewed_by: status === 'pending' ? undefined : userIds['staff@campus.edu'],
          });
        }
        n++;
      }
    }
  }

  console.log('Seed complete. Demo password for all users:', DEMO_PASSWORD);
}

if (require.main === module) {
  seed()
    .then(() => disconnect())
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = seed;
