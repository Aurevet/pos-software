// Vercel serverless entry point: /api/<endpoint> → api/_backend/app.js
'use strict';

const { handle } = require('./_backend/app');

module.exports = (req, res) => {
  const endpoint = (req.query && req.query.endpoint) || new URL(req.url, 'http://x').pathname.split('/').pop();
  return handle(req, res, String(endpoint || ''));
};
