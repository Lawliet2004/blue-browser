const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const Database = require('better-sqlite3');
const path = require('path');
const { randomUUID } = require('crypto');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '100mb' }));

// Persistence
const db = new Database(path.join(__dirname, 'sync_v2.db'));

// Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    hashed_token TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    last_seen INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS sync_data (
    user_id TEXT NOT NULL,
    category TEXT NOT NULL, -- 'bookmarks', 'history', 'tabs', etc.
    encrypted_payload TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, category),
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

// Prepared Statements
const getUser = db.prepare('SELECT * FROM users WHERE hashed_token = ?');
const upsertData = db.prepare(`
  INSERT INTO sync_data (user_id, category, encrypted_payload, version, updated_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(user_id, category) DO UPDATE SET
    encrypted_payload = excluded.encrypted_payload,
    version = sync_data.version + 1,
    updated_at = excluded.updated_at
`);
const getData = db.prepare('SELECT * FROM sync_data WHERE user_id = ? AND category = ?');
const getAllData = db.prepare('SELECT * FROM sync_data WHERE user_id = ?');

// Middleware: Simple Auth
const authenticate = (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  const user = getUser.get(token);
  if (!user) return res.status(401).json({ error: 'Invalid token' });
  
  req.user = user;
  next();
};

// Endpoints
app.post('/auth/register', (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'Username required' });
  
  const userId = randomUUID();
  const token = randomUUID(); // In a real app, use better hashing
  
  try {
    db.prepare('INSERT INTO users (id, username, hashed_token, created_at) VALUES (?, ?, ?, ?)')
      .run(userId, username, token, Date.now());
    res.json({ userId, token });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(400).json({ error: 'Username taken' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/sync/push', authenticate, (req, res) => {
  const { category, payload } = req.body;
  if (!category || !payload) return res.status(400).json({ error: 'Missing data' });
  
  try {
    upsertData.run(req.user.id, category, payload, 1, Date.now());
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sync failed' });
  }
});

app.get('/sync/pull/:category', authenticate, (req, res) => {
  const { category } = req.params;
  try {
    const row = getData.get(req.user.id, category);
    if (!row) return res.status(404).json({ error: 'No data' });
    res.json({ payload: row.encrypted_payload, version: row.version, updatedAt: row.updated_at });
  } catch (err) {
    res.status(500).json({ error: 'Fetch failed' });
  }
});

app.get('/sync/all', authenticate, (req, res) => {
  try {
    const rows = getAllData.all(req.user.id);
    res.json(rows.map(r => ({
      category: r.category,
      payload: r.encrypted_payload,
      version: r.version,
      updatedAt: r.updated_at
    })));
  } catch (err) {
    res.status(500).json({ error: 'Fetch failed' });
  }
});

app.listen(port, () => {
  console.log(`Production-ready sync server running at http://localhost:${port}`);
});
