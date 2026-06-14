import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { DEFAULT_SETTINGS } from '../../shared/settings-types';

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDatabase() first.');
  return db;
}

export function isDatabaseInitialized(): boolean {
  return db !== null;
}

export function initDatabase(): Database.Database {
  const userDataPath = app.getPath('userData');
  if (!fs.existsSync(userDataPath)) fs.mkdirSync(userDataPath, { recursive: true });
  const dbPath = path.join(userDataPath, 'chrome-clone.db');

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      url TEXT NOT NULL,
      title TEXT,
      favicon TEXT,
      visit_time INTEGER NOT NULL,
      visit_count INTEGER DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS idx_history_url_profile ON history(url, profile_id);
    CREATE INDEX IF NOT EXISTS idx_history_time_profile ON history(visit_time DESC, profile_id);

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      favicon TEXT,
      folder TEXT DEFAULT 'Bookmarks bar',
      created_at INTEGER NOT NULL,
      position INTEGER DEFAULT 0,
      UNIQUE(url, profile_id)
    );
    CREATE INDEX IF NOT EXISTS idx_bookmarks_folder_profile ON bookmarks(folder, profile_id);

    CREATE TABLE IF NOT EXISTS reading_list (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      favicon TEXT,
      created_at INTEGER NOT NULL,
      read_status INTEGER DEFAULT 0,
      UNIQUE(url, profile_id)
    );
    CREATE INDEX IF NOT EXISTS idx_reading_list_url_profile ON reading_list(url, profile_id);

    CREATE TABLE IF NOT EXISTS downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      url TEXT NOT NULL,
      filename TEXT NOT NULL,
      save_path TEXT,
      total_bytes INTEGER DEFAULT 0,
      received_bytes INTEGER DEFAULT 0,
      state TEXT DEFAULT 'in_progress',
      started_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_downloads_started_profile ON downloads(started_at DESC, profile_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      value TEXT NOT NULL,
      PRIMARY KEY (key, profile_id)
    );
    CREATE TABLE IF NOT EXISTS permissions (
      origin TEXT NOT NULL,
      permission TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      setting TEXT NOT NULL,
      PRIMARY KEY (origin, permission, profile_id)
    );
    CREATE INDEX IF NOT EXISTS idx_permissions_origin_profile ON permissions(origin, profile_id);
  `);

  // Run individual DDL for passwords table
  db.exec(`
    CREATE TABLE IF NOT EXISTS passwords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      origin TEXT NOT NULL,
      action_url TEXT NOT NULL,
      username_element TEXT NOT NULL,
      password_element TEXT NOT NULL,
      username_value TEXT NOT NULL,
      encrypted_password TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      times_used INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_passwords_origin_profile ON passwords(origin, profile_id);
  `);

  // Create table for extensions
  db.exec(`
    CREATE TABLE IF NOT EXISTS extensions (
      id TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      path TEXT NOT NULL,
      name TEXT NOT NULL,
      version TEXT NOT NULL,
      manifestVersion INTEGER DEFAULT 2,
      permissions TEXT DEFAULT '[]',
      installSource TEXT DEFAULT 'local',
      updatedAt INTEGER DEFAULT 0,
      warnings TEXT DEFAULT '[]',
      enabled BOOLEAN DEFAULT 1,
      PRIMARY KEY (id, profile_id)
    );
  `);

  // Migration: add enabled column if missing
  try {
    const columns = db.pragma('table_info(extensions)') as any[];
    if (!columns.some(c => c.name === 'enabled')) db.exec('ALTER TABLE extensions ADD COLUMN enabled BOOLEAN DEFAULT 1');
    if (!columns.some(c => c.name === 'manifestVersion')) db.exec('ALTER TABLE extensions ADD COLUMN manifestVersion INTEGER DEFAULT 2');
    if (!columns.some(c => c.name === 'permissions')) db.exec("ALTER TABLE extensions ADD COLUMN permissions TEXT DEFAULT '[]'");
    if (!columns.some(c => c.name === 'installSource')) db.exec("ALTER TABLE extensions ADD COLUMN installSource TEXT DEFAULT 'local'");
    if (!columns.some(c => c.name === 'updatedAt')) db.exec('ALTER TABLE extensions ADD COLUMN updatedAt INTEGER DEFAULT 0');
    if (!columns.some(c => c.name === 'warnings')) db.exec("ALTER TABLE extensions ADD COLUMN warnings TEXT DEFAULT '[]'");
  } catch (err) {
    console.error('Failed to migrate extensions table:', err);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_tombstones (
      entity_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      deleted_at INTEGER NOT NULL,
      profile_id TEXT DEFAULT 'default',
      PRIMARY KEY (entity_id, entity_type, profile_id)
    );

    CREATE TABLE IF NOT EXISTS bookmark_folders (
      name TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      PRIMARY KEY (name, profile_id)
    );

    CREATE TABLE IF NOT EXISTS tab_groups (
      id TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      title TEXT NOT NULL,
      color TEXT NOT NULL,
      collapsed BOOLEAN DEFAULT 0,
      PRIMARY KEY (id, profile_id)
    );

    CREATE TABLE IF NOT EXISTS shortcuts (
      action TEXT NOT NULL,
      profile_id TEXT DEFAULT 'default',
      key TEXT NOT NULL,
      PRIMARY KEY (action, profile_id)
    );

    CREATE TABLE IF NOT EXISTS passkeys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      rp_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_display_name TEXT NOT NULL,
      credential_id TEXT NOT NULL,
      public_key TEXT NOT NULL,
      encrypted_private_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      times_used INTEGER DEFAULT 0,
      UNIQUE(credential_id, profile_id)
    );
    CREATE INDEX IF NOT EXISTS idx_passkeys_rp_id_profile ON passkeys(rp_id, profile_id);

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      full_name TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      street_address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      zip_code TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT DEFAULT 'default',
      cardholder_name TEXT NOT NULL DEFAULT '',
      encrypted_card_number TEXT NOT NULL,
      expiration_month INTEGER NOT NULL,
      expiration_year INTEGER NOT NULL,
      encrypted_cvc TEXT NOT NULL DEFAULT '',
      nickname TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS open_tabs (
      id TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      window_id TEXT NOT NULL,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      favicon TEXT,
      is_active BOOLEAN DEFAULT 0,
      is_pinned BOOLEAN DEFAULT 0,
      group_id TEXT,
      order_index INTEGER NOT NULL,
      PRIMARY KEY (id, profile_id)
    );
    CREATE INDEX IF NOT EXISTS idx_open_tabs_profile ON open_tabs(profile_id);
    CREATE INDEX IF NOT EXISTS idx_open_tabs_window ON open_tabs(window_id);

    CREATE TABLE IF NOT EXISTS extension_storage (
      extension_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (extension_id, key)
    );
    CREATE INDEX IF NOT EXISTS idx_extension_storage_id ON extension_storage(extension_id);
  `);

  runMigrations(db);

  seedProfileData('default');

  return db;
}

export function seedProfileData(profileId: string): void {
  const db = getDb();
  
  // Initialize default shortcuts
  const defaultShortcuts = [
    { action: 'tab-new', key: 'Ctrl+T' },
    { action: 'tab-close', key: 'Ctrl+W' },
    { action: 'tab-restore', key: 'Ctrl+Shift+T' },
    { action: 'window-new', key: 'Ctrl+N' },
    { action: 'window-incognito', key: 'Ctrl+Shift+N' },
    { action: 'bookmarks-toggle', key: 'Ctrl+Shift+B' },
    { action: 'history-show', key: 'Ctrl+H' },
    { action: 'find-in-page', key: 'Ctrl+F' },
    { action: 'reload', key: 'Ctrl+R' },
    { action: 'hard-reload', key: 'Ctrl+Shift+R' },
    { action: 'sidebar-toggle', key: 'Ctrl+S' },
  ];
  
  const insertShortcut = db.prepare('INSERT OR IGNORE INTO shortcuts (profile_id, action, key) VALUES (?, ?, ?)');
  for (const s of defaultShortcuts) {
    insertShortcut.run(profileId, s.action, s.key);
  }

  // Initialize default folders
  db.prepare("INSERT OR IGNORE INTO bookmark_folders (profile_id, name) VALUES (?, 'Bookmarks bar')").run(profileId);
  db.prepare("INSERT OR IGNORE INTO bookmark_folders (profile_id, name) VALUES (?, 'Other bookmarks')").run(profileId);

  // Seed default settings
  const insertDefault = db.prepare('INSERT OR IGNORE INTO settings (profile_id, key, value) VALUES (?, ?, ?)');
  const txn = db.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      insertDefault.run(profileId, key, JSON.stringify(value));
    }
    // Set default download location to user's Downloads folder
    let downloadPath = '';
    try {
      downloadPath = app.getPath('downloads');
    } catch {
      downloadPath = path.join(process.env.USERPROFILE || process.env.HOME || '', 'Downloads');
    }
    insertDefault.run(profileId, 'downloadLocation', JSON.stringify(downloadPath));
  });
  txn();

  // v1 compact-chrome default: reclaim vertical page space by hiding the
  // bookmarks bar unless the user later turns it back on in Settings.
  const compactChromeMigration = db
    .prepare('SELECT value FROM settings WHERE key = ? AND profile_id = ?')
    .get('compactChromeDefaultApplied', profileId) as { value: string } | undefined;
  if (!compactChromeMigration) {
    db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value')
      .run(profileId, 'showBookmarksBar', JSON.stringify(false));
    db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?)').run(profileId, 'compactChromeDefaultApplied', JSON.stringify(true));
  }

  const braveSidebarMigration = db
    .prepare('SELECT value FROM settings WHERE key = ? AND profile_id = ?')
    .get('braveSidebarDefaultApplied', profileId) as { value: string } | undefined;
  if (!braveSidebarMigration) {
    const upsert = db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?) ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value');
    upsert.run(profileId, 'tabLayout', JSON.stringify('vertical'));
    upsert.run(profileId, 'sidebarWidth', JSON.stringify(276));
    upsert.run(profileId, 'sidebarCollapsed', JSON.stringify(false));
    db.prepare('INSERT INTO settings (profile_id, key, value) VALUES (?, ?, ?)').run(profileId, 'braveSidebarDefaultApplied', JSON.stringify(true));
  }
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/**
 * Robustly adds profile_id and updates constraints for existing tables.
 */
function runMigrations(db: Database.Database) {
  const tables = [
    { name: 'history', pks: ['id'] },
    { name: 'bookmarks', pks: ['id'], uniques: [['url', 'profile_id']] },
    { name: 'reading_list', pks: ['id'], uniques: [['url', 'profile_id']] },
    { name: 'downloads', pks: ['id'] },
    { name: 'settings', pks: ['key', 'profile_id'] },
    { name: 'permissions', pks: ['origin', 'permission', 'profile_id'] },
    { name: 'passwords', pks: ['id'] },
    { name: 'extensions', pks: ['id', 'profile_id'] },
    { name: 'bookmark_folders', pks: ['name', 'profile_id'] },
    { name: 'tab_groups', pks: ['id', 'profile_id'] },
    { name: 'shortcuts', pks: ['action', 'profile_id'] },
    { name: 'passkeys', pks: ['id'], uniques: [['credential_id', 'profile_id']] },
    { name: 'addresses', pks: ['id'] },
    { name: 'payment_methods', pks: ['id'] },
  ];

  for (const table of tables) {
    const columns = db.pragma(`table_info(${table.name})`) as any[];
    const hasProfileId = columns.some((c) => c.name === 'profile_id');

    if (!hasProfileId) {
      console.log(`[db] Migrating table: ${table.name}`);
      try {
        db.exec(`ALTER TABLE ${table.name} ADD COLUMN profile_id TEXT DEFAULT 'default'`);
      } catch (err) {
        console.error(`[db] Failed to add profile_id to ${table.name}:`, err);
      }
    }
  }
}
