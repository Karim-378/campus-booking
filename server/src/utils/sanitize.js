const sanitizeHtml = require('sanitize-html');

// Strip all HTML from user text (XSS protection)
const clean = (s) => (typeof s === 'string' ? sanitizeHtml(s, { allowedTags: [], allowedAttributes: {} }).trim() : s);

// Express middleware: sanitize every string in req.body
function sanitizeBody(req, res, next) {
  const walk = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const k of Object.keys(obj)) {
      if (k.toLowerCase().includes('password')) continue; // never alter passwords
      if (typeof obj[k] === 'string') obj[k] = clean(obj[k]);
      else walk(obj[k]);
    }
  };
  walk(req.body);
  next();
}

// NoSQL injection protection: remove keys like "$ne", "$gt" or "a.b" from user input,
// so {"email": {"$ne": null}} can never become a MongoDB operator.
function stripOperators(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const k of Object.keys(obj)) {
    if (k.startsWith('$') || k.includes('.')) delete obj[k];
    else stripOperators(obj[k]);
  }
}

function noSqlSanitize(req, res, next) {
  stripOperators(req.body);
  stripOperators(req.query);
  stripOperators(req.params);
  next();
}

// Escape user text before using it inside a RegExp (prevents ReDoS / regex injection)
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { clean, sanitizeBody, noSqlSanitize, stripOperators, escapeRegex };
