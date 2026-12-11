const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const config = require('./config');
const { sanitizeBody, noSqlSanitize } = require('./utils/sanitize');
const { notFound, errorHandler } = require('./middleware/errors');
const { uploadDir } = require('./services/upload');

const app = express();
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Strict CORS: only the configured frontend origin(s)
app.use(cors({
  origin: (origin, cb) => (!origin || config.clientOrigin.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS'))),
  credentials: true,
}));
if (config.env !== 'test') app.use(morgan('tiny'));
app.use(express.json({ limit: '100kb' }));
app.use(sanitizeBody); // XSS: strip HTML from every string
app.use(noSqlSanitize); // NoSQL injection: strip $operators from body/query/params

// Global API rate limit
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: config.env === 'test' ? 10000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
}));

// Health check (used by the hosting platform and CI)
app.get('/api/health', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ status: 'ok', db: 'up', uptime: process.uptime() });
  } catch (e) {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

app.use('/uploads', express.static(uploadDir));

const v1 = express.Router();
v1.use('/auth', require('./routes/auth'));
v1.use('/resources', require('./routes/resources'));
v1.use('/bookings', require('./routes/bookings'));
v1.use('/users', require('./routes/users'));
v1.use('/notifications', require('./routes/notifications'));
v1.use('/dashboard', require('./routes/dashboard'));
app.use('/api/v1', v1);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
