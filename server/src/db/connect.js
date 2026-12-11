const mongoose = require('mongoose');
const config = require('../config');

mongoose.set('strictQuery', true);

async function connect(uri = config.mongoUri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

const disconnect = () => mongoose.disconnect();

module.exports = { connect, disconnect, mongoose };
