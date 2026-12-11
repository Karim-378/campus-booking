const { mongoose } = require('../connect');
const { Booking, User, Resource, BOOKING_STATUSES, ROLES } = require('../../models');

const num = ['int', 'long', 'double', 'decimal'];

// Second line of defence: MongoDB itself rejects malformed documents ($jsonSchema),
// even if they are written by something other than this API.
const validators = [
  [
    Booking,
    {
      bsonType: 'object',
      required: ['resource', 'user', 'start_time', 'end_time', 'status'],
      properties: {
        resource: { bsonType: 'objectId' },
        user: { bsonType: 'objectId' },
        start_time: { bsonType: 'date' },
        end_time: { bsonType: 'date' },
        status: { enum: BOOKING_STATUSES },
      },
    },
  ],
  [
    User,
    {
      bsonType: 'object',
      required: ['full_name', 'email', 'password_hash', 'role'],
      properties: { email: { bsonType: 'string' }, role: { enum: ROLES } },
    },
  ],
  [
    Resource,
    {
      bsonType: 'object',
      required: ['name', 'capacity', 'resource_type'],
      properties: { capacity: { bsonType: num, minimum: 1 }, resource_type: { bsonType: 'objectId' } },
    },
  ],
];

module.exports = {
  async up() {
    for (const [Model, schema] of validators) {
      try {
        await mongoose.connection.db.command({
          collMod: Model.collection.name,
          validator: { $jsonSchema: schema },
          validationLevel: 'moderate',
          validationAction: 'error',
        });
        console.log(`  validator set on ${Model.collection.name}`);
      } catch (e) {
        // Some managed tiers restrict collMod; the Mongoose schemas still validate everything.
        console.warn(`  (skipped DB-level validator for ${Model.collection.name}: ${e.message})`);
      }
    }
  },
};
