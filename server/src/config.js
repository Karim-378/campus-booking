require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const isTest = process.env.NODE_ENV === 'test';
if (!isTest) {
  for (const k of required) {
    if (!process.env[k]) throw new Error(`Missing env var ${k} (copy server/.env.example to server/.env)`);
  }
}

module.exports = {
  port: process.env.PORT || 4000,
  env: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI,
  accessSecret: process.env.JWT_ACCESS_SECRET || 'test_access',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'test_refresh',
  accessTtl: '15m',
  refreshTtlDays: 7,
  clientOrigin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim()),
};
