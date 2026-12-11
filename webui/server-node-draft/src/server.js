'use strict';
const path = require('node:path');
const { openDb } = require('./db');
const { createApp } = require('./app');

const HOST = '127.0.0.1';               // 로컬 전용. 바꾸지 않는다.
const PORT = Number(process.env.PORT) || 3001;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'app.db');
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

const app = createApp({ db: openDb(DB_FILE), secureCookie: process.env.COOKIE_SECURE === '1', corsOrigins });
app.listen(PORT, HOST, () => console.log(`Project Hub API: http://${HOST}:${PORT}  (db: ${DB_FILE})`));
