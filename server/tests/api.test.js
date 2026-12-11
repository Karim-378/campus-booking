/**
 * Integration tests - require a MongoDB test database.
 *   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/campus_booking_test npm test
 * WARNING: the whole test database is DROPPED before the tests run - never point it at real data.
 * They are skipped automatically when TEST_MONGODB_URI is not set.
 */
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || '';

const request = require('supertest');

const hasDb = !!process.env.TEST_MONGODB_URI;
const d = hasDb ? describe : describe.skip;

d('API integration', () => {
  let app;
  let mongoose;
  const tokens = {};
  const PASSWORD = 'Password123!';
  const FAKE_ID = '507f1f77bcf86cd799439011';

  const login = async (email) => {
    const r = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
    return r.body;
  };
  const auth = (role) => ({ Authorization: `Bearer ${tokens[role]}` });

  beforeAll(async () => {
    app = require('../src/app');
    ({ mongoose } = require('../src/db/connect'));
    await require('../src/db/connect').connect();
    await mongoose.connection.dropDatabase();
    await require('../src/db/seed')();
    for (const [k, e] of [['admin', 'admin@campus.edu'], ['staff', 'staff@campus.edu'], ['student', 'student@campus.edu']]) {
      tokens[k] = (await login(e)).accessToken;
    }
  });
  afterAll(async () => {
    await mongoose.disconnect();
  });

  test('GET /api/health returns ok', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('ok');
  });

  test('register creates a student and validates input', async () => {
    const bad = await request(app).post('/api/v1/auth/register').send({ email: 'x', password: '1' });
    expect(bad.status).toBe(422);
    const ok = await request(app).post('/api/v1/auth/register')
      .send({ full_name: 'New Student', email: 'new@campus.edu', password: PASSWORD });
    expect(ok.status).toBe(201);
    expect(ok.body.user.role).toBe('student');
  });

  test('duplicate registration returns 409', async () => {
    const r = await request(app).post('/api/v1/auth/register')
      .send({ full_name: 'Dup', email: 'student@campus.edu', password: PASSWORD });
    expect(r.status).toBe(409);
  });

  test('login fails with wrong password', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: 'student@campus.edu', password: 'nope-nope' });
    expect(r.status).toBe(401);
  });

  test('NoSQL injection in login is rejected', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(r.status).not.toBe(200);
    expect([401, 422]).toContain(r.status);
  });

  test('refresh token rotation: old token is rejected after use', async () => {
    const { refreshToken } = await login('student@campus.edu');
    const first = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(first.status).toBe(200);
    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(reuse.status).toBe(401);
  });

  test('protected route without token returns 401', async () => {
    const r = await request(app).get('/api/v1/resources');
    expect(r.status).toBe(401);
  });

  test('resources: pagination + filters', async () => {
    const r = await request(app).get('/api/v1/resources?limit=3&page=1').set(auth('student'));
    expect(r.status).toBe(200);
    expect(r.body.data.length).toBe(3);
    expect(r.body.total).toBeGreaterThan(3);
    const filtered = await request(app).get('/api/v1/resources?minCapacity=100').set(auth('student'));
    expect(filtered.body.data.length).toBeGreaterThan(0);
    expect(filtered.body.data.every((x) => x.capacity >= 100)).toBe(true);
  });

  test('invalid ObjectId in the URL returns 422', async () => {
    const r = await request(app).get('/api/v1/resources/not-an-id').set(auth('student'));
    expect(r.status).toBe(422);
  });

  test('RBAC: student cannot create resources (403)', async () => {
    const r = await request(app).post('/api/v1/resources').set(auth('student'))
      .field('name', 'Hack').field('resource_type_id', FAKE_ID).field('capacity', 2);
    expect(r.status).toBe(403);
  });

  test('RBAC: student cannot see dashboard, staff cannot see users', async () => {
    expect((await request(app).get('/api/v1/dashboard/stats').set(auth('student'))).status).toBe(403);
    expect((await request(app).get('/api/v1/users').set(auth('staff'))).status).toBe(403);
  });

  test('admin can create a resource', async () => {
    const meta = await request(app).get('/api/v1/resources/meta').set(auth('admin'));
    const typeId = meta.body.types[0].id;
    const r = await request(app).post('/api/v1/resources').set(auth('admin'))
      .field('name', 'Test Room').field('resource_type_id', typeId).field('capacity', 4);
    expect(r.status).toBe(201);
    expect(r.body.name).toBe('Test Room');
  });

  test('resource with a non-existent type is rejected', async () => {
    const r = await request(app).post('/api/v1/resources').set(auth('admin'))
      .field('name', 'Ghost Room').field('resource_type_id', FAKE_ID).field('capacity', 4);
    expect(r.status).toBe(422);
  });

  describe('booking workflow', () => {
    let resourceId;
    let bookingId;
    const start = new Date(Date.now() + 5 * 864e5);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 36e5);

    beforeAll(async () => {
      const r = await request(app).get('/api/v1/resources').query({ search: 'Test Room' }).set(auth('admin'));
      resourceId = r.body.data[0].id;
    });

    test('student creates a pending booking', async () => {
      const r = await request(app).post('/api/v1/bookings').set(auth('student'))
        .send({ resource_id: resourceId, start_time: start.toISOString(), end_time: end.toISOString(), purpose: 'Study' });
      expect(r.status).toBe(201);
      expect(r.body.status).toBe('pending');
      bookingId = r.body.id;
    });

    test('overlapping booking is rejected with 409', async () => {
      const r = await request(app).post('/api/v1/bookings').set(auth('staff'))
        .send({ resource_id: resourceId, start_time: start.toISOString(), end_time: end.toISOString() });
      expect(r.status).toBe(409);
    });

    test('concurrent requests for the same slot: exactly one wins', async () => {
      const s = new Date(start.getTime() + 24 * 36e5);
      const e = new Date(s.getTime() + 36e5);
      const body = { resource_id: resourceId, start_time: s.toISOString(), end_time: e.toISOString() };
      const results = await Promise.all([
        request(app).post('/api/v1/bookings').set(auth('student')).send(body),
        request(app).post('/api/v1/bookings').set(auth('staff')).send(body),
        request(app).post('/api/v1/bookings').set(auth('admin')).send(body),
      ]);
      const codes = results.map((x) => x.status);
      expect(codes.filter((c) => c === 201).length).toBe(1);
      expect(codes.filter((c) => c === 409).length).toBe(2);
    });

    test('booking in the past is rejected', async () => {
      const r = await request(app).post('/api/v1/bookings').set(auth('student'))
        .send({ resource_id: resourceId, start_time: '2020-01-01T10:00:00Z', end_time: '2020-01-01T11:00:00Z' });
      expect(r.status).toBe(422);
    });

    test('student cannot approve bookings (403)', async () => {
      const r = await request(app).patch(`/api/v1/bookings/${bookingId}/review`).set(auth('student')).send({ decision: 'approved' });
      expect(r.status).toBe(403);
    });

    test('staff approves and the student gets a notification', async () => {
      const r = await request(app).patch(`/api/v1/bookings/${bookingId}/review`).set(auth('staff')).send({ decision: 'approved' });
      expect(r.status).toBe(200);
      const n = await request(app).get('/api/v1/notifications').set(auth('student'));
      expect(n.body.data.some((x) => x.title.includes('approved'))).toBe(true);
    });

    test('a booking cannot be reviewed twice', async () => {
      const r = await request(app).patch(`/api/v1/bookings/${bookingId}/review`).set(auth('staff')).send({ decision: 'rejected' });
      expect(r.status).toBe(409);
    });

    test('staff dashboard returns aggregated stats', async () => {
      const r = await request(app).get('/api/v1/dashboard/stats').set(auth('staff'));
      expect(r.status).toBe(200);
      expect(r.body.totals.bookings).toBeGreaterThan(0);
      expect(Array.isArray(r.body.byStatus)).toBe(true);
      expect(Array.isArray(r.body.topResources)).toBe(true);
    });
  });

  test('XSS payload in purpose is stripped', async () => {
    const list = await request(app).get('/api/v1/resources?limit=1').set(auth('student'));
    const start = new Date(Date.now() + 8 * 864e5);
    start.setHours(15, 0, 0, 0);
    const r = await request(app).post('/api/v1/bookings').set(auth('student')).send({
      resource_id: list.body.data[0].id,
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + 36e5).toISOString(),
      purpose: '<script>alert(1)</script>Lab',
    });
    expect([201, 409]).toContain(r.status);
    if (r.status === 201) expect(r.body.purpose).toBe('Lab');
  });

  test('unknown route returns 404 JSON', async () => {
    const r = await request(app).get('/api/v1/nope').set(auth('admin'));
    expect(r.status).toBe(404);
  });
});
