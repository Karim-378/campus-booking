process.env.NODE_ENV = 'test';
const jwt = require('jsonwebtoken');
const config = require('../src/config');
const { authenticate, authorize } = require('../src/middleware/auth');
const { clean, sanitizeBody, noSqlSanitize, stripOperators, escapeRegex } = require('../src/utils/sanitize');
const { errorHandler, notFound, HttpError } = require('../src/middleware/errors');

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('sanitize (XSS protection)', () => {
  test('strips script tags', () => {
    expect(clean('<script>alert(1)</script>hello')).toBe('hello');
  });
  test('strips html attributes/tags', () => {
    expect(clean('<img src=x onerror=alert(1)>text')).toBe('text');
  });
  test('sanitizeBody cleans nested strings but not passwords', () => {
    const req = { body: { name: '<b>Bob</b>', nested: { x: '<i>y</i>' }, password: '<b>pw</b>' } };
    sanitizeBody(req, {}, () => {});
    expect(req.body.name).toBe('Bob');
    expect(req.body.nested.x).toBe('y');
    expect(req.body.password).toBe('<b>pw</b>');
  });
});

describe('NoSQL injection protection', () => {
  test('removes $operators from nested objects', () => {
    const body = { email: { $ne: null }, password: { $gt: '' }, ok: 'value' };
    stripOperators(body);
    expect(body.email).toEqual({});
    expect(body.password).toEqual({});
    expect(body.ok).toBe('value');
  });
  test('middleware cleans body, query and params and calls next', () => {
    const req = { body: { $where: '1' }, query: { 'a.b': 'x', status: 'pending' }, params: {} };
    const next = jest.fn();
    noSqlSanitize(req, {}, next);
    expect(req.body).toEqual({});
    expect(req.query).toEqual({ status: 'pending' });
    expect(next).toHaveBeenCalled();
  });
  test('escapeRegex neutralises regex metacharacters', () => {
    expect(escapeRegex('a.*(b)')).toBe('a\\.\\*\\(b\\)');
    expect(new RegExp(escapeRegex('.*')).test('abc')).toBe(false);
  });
});

describe('authenticate middleware', () => {
  test('rejects missing token with 401', () => {
    const res = mockRes();
    authenticate({ headers: {} }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });
  test('rejects invalid token with 401', () => {
    const res = mockRes();
    authenticate({ headers: { authorization: 'Bearer garbage' } }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });
  test('accepts valid token and sets req.user', () => {
    const token = jwt.sign({ sub: '64b0c0ffee0c0ffee0c0ffee', role: 'staff' }, config.accessSecret);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = jest.fn();
    authenticate(req, mockRes(), next);
    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: '64b0c0ffee0c0ffee0c0ffee', role: 'staff' });
  });
});

describe('authorize middleware (RBAC)', () => {
  test('allows permitted role', () => {
    const next = jest.fn();
    authorize('admin', 'staff')({ user: { role: 'staff' } }, mockRes(), next);
    expect(next).toHaveBeenCalled();
  });
  test('blocks forbidden role with 403', () => {
    const res = mockRes();
    authorize('admin')({ user: { role: 'student' } }, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });
});

describe('error handling', () => {
  test('HttpError maps to its status', () => {
    const res = mockRes();
    errorHandler(new HttpError(409, 'Conflict'), {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(409);
  });
  test('unknown errors become 500 without leaking details', () => {
    const res = mockRes();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    errorHandler(new Error('db password is x'), {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json.mock.calls[0][0].error).toBe('Internal server error');
  });
  test('MongoDB duplicate key (11000) becomes 409', () => {
    const res = mockRes();
    errorHandler(Object.assign(new Error('E11000 dup'), { code: 11000 }), {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(409);
  });
  test('Mongoose ValidationError becomes 422 with details', () => {
    const res = mockRes();
    const err = Object.assign(new Error('x'), {
      name: 'ValidationError',
      errors: { capacity: { path: 'capacity', message: 'too small' } },
    });
    errorHandler(err, {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json.mock.calls[0][0].details[0]).toEqual({ field: 'capacity', message: 'too small' });
  });
  test('Mongoose CastError (bad ObjectId) becomes 400', () => {
    const res = mockRes();
    errorHandler(Object.assign(new Error('cast'), { name: 'CastError', path: '_id' }), {}, res, () => {});
    expect(res.status).toHaveBeenCalledWith(400);
  });
  test('notFound returns 404', () => {
    const res = mockRes();
    notFound({ method: 'GET', originalUrl: '/x' }, res);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
