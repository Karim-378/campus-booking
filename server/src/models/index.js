/**
 * All Mongoose models (9 collections).
 *
 * Relationships (see ERD in README):
 *   Department 1-N User, Department 1-N Resource
 *   ResourceType 1-N Resource
 *   Resource N-M Amenity   (Resource.amenities = array of Amenity ids)
 *   User 1-N Booking, Resource 1-N Booking, User 1-N Booking (reviewed_by)
 *   User 1-N Notification, User 1-N RefreshToken, User 1-N AuditLog
 */
const mongoose = require('mongoose');

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

const BOOKING_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'];
const ROLES = ['admin', 'staff', 'student'];

// Every schema: created_at timestamp + JSON output with `id` (no _id / __v)
function build(definition) {
  const schema = new Schema(definition, { timestamps: { createdAt: 'created_at', updatedAt: false } });
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (doc, ret) => {
      delete ret._id;
      return ret;
    },
  });
  return schema;
}

// MongoDB has no foreign keys, so referential integrity is enforced here:
// a reference is rejected when the referenced document does not exist.
const mustExist = (modelName) => ({
  validator: async (value) => !value || !!(await mongoose.model(modelName).exists({ _id: value })),
  message: (props) => `${props.path} references a ${modelName} that does not exist`,
});

const Department = mongoose.model(
  'Department',
  build({ name: { type: String, required: true, unique: true, trim: true, maxlength: 120 } })
);

const userSchema = build({
  full_name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
  password_hash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'student' },
  department: { type: ObjectId, ref: 'Department', validate: mustExist('Department') },
  is_active: { type: Boolean, default: true },
});
userSchema.index({ role: 1 });
userSchema.index({ department: 1 });
const User = mongoose.model('User', userSchema);

const ResourceType = mongoose.model(
  'ResourceType',
  build({ name: { type: String, required: true, unique: true, trim: true, maxlength: 80 } })
);

const Amenity = mongoose.model(
  'Amenity',
  build({ name: { type: String, required: true, unique: true, trim: true, maxlength: 80 } })
);

const resourceSchema = build({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 1000 },
  location: { type: String, trim: true, maxlength: 160 },
  capacity: {
    type: Number,
    required: true,
    min: 1,
    validate: { validator: Number.isInteger, message: 'capacity must be a whole number' },
  },
  image_url: { type: String },
  resource_type: { type: ObjectId, ref: 'ResourceType', required: true, validate: mustExist('ResourceType') },
  department: { type: ObjectId, ref: 'Department', validate: mustExist('Department') },
  amenities: [{ type: ObjectId, ref: 'Amenity' }], // many-to-many
  is_active: { type: Boolean, default: true },
});
resourceSchema.index({ resource_type: 1 });
resourceSchema.index({ department: 1 });
resourceSchema.index({ is_active: 1, name: 1 });
const Resource = mongoose.model('Resource', resourceSchema);

const bookingSchema = build({
  resource: { type: ObjectId, ref: 'Resource', required: true, validate: mustExist('Resource') },
  user: { type: ObjectId, ref: 'User', required: true, validate: mustExist('User') },
  start_time: { type: Date, required: true },
  end_time: {
    type: Date,
    required: true,
    validate: {
      validator(v) {
        return !this.start_time || v > this.start_time;
      },
      message: 'end_time must be after start_time',
    },
  },
  purpose: { type: String, trim: true, maxlength: 255 },
  status: { type: String, enum: BOOKING_STATUSES, default: 'pending' },
  reviewed_by: { type: ObjectId, ref: 'User' },
  review_note: { type: String, maxlength: 255 },
  reminder_sent: { type: Boolean, default: false },
});
bookingSchema.index({ resource: 1, start_time: 1, end_time: 1 }); // overlap checks / calendar
bookingSchema.index({ user: 1, start_time: -1 });
bookingSchema.index({ status: 1 });
const Booking = mongoose.model('Booking', bookingSchema);

const notificationSchema = build({
  user: { type: ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true },
  is_read: { type: Boolean, default: false },
});
notificationSchema.index({ user: 1, is_read: 1, created_at: -1 });
const Notification = mongoose.model('Notification', notificationSchema);

const refreshSchema = build({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  token_hash: { type: String, required: true, unique: true },
  expires_at: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
});
refreshSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 }); // TTL: expired tokens are auto-deleted
const RefreshToken = mongoose.model('RefreshToken', refreshSchema);

const AuditLog = mongoose.model(
  'AuditLog',
  build({
    user: { type: ObjectId, ref: 'User' },
    action: { type: String, required: true, maxlength: 80 },
    entity: { type: String, maxlength: 80 },
    entity_id: { type: String },
  })
);

module.exports = {
  Department,
  User,
  ResourceType,
  Amenity,
  Resource,
  Booking,
  Notification,
  RefreshToken,
  AuditLog,
  BOOKING_STATUSES,
  ROLES,
};
