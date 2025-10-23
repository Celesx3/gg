// src/db.js (sql.js variant - pure JS, no native build)
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const dbPath = path.join(__dirname, '..', 'data.sqlite'); // we will read/write the raw DB bytes

let SQL = null;
let db = null;

const WASTE_TYPES = [
  'Хүнсний ногооны хаягдал',
  'Жимс, хүнсний хаягдал',
  'Кофены хаягдал',
  'Цайны навч',
  'Тахианы өндөгний хальс',
  'Гурилан бүтээгдэхүүн (талх, паста, будаа)',
  'Мах, яс (хязгаарлагдмал хэрэглээ)',
  'Сүү (хязгаарлагдмал хэрэглээ)',
  'Тос (био түлшний зориулалттай)',
  'Бусад'
];

const CITIES = [
  { city: 'Улаанбаатар', districts: ['Баянгол', 'Баянгзурх', 'Сонгинохайрхан', 'Хан-Уул', 'Сүхбаатар', 'Багануур', 'Багахангай', 'Налайх']},
  { city: 'Дархан', districts: ['Дархан-1', 'Дархан-2', 'Шарын Гол']},
  { city: 'Эрдэнэт', districts: ['Баян-Ундур', 'Жаргалант']},
  { city: 'Бусад', districts: ['—']}
];

async function ensureDb() {
  if (db) return db;
  if (!SQL) SQL = await initSqlJs({});
  if (fs.existsSync(dbPath)) {
    const filebuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(filebuffer);
  } else {
    db = new SQL.Database();
    db.run(`
      CREATE TABLE IF NOT EXISTS listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        org_name TEXT NOT NULL,
        org_type TEXT NOT NULL DEFAULT 'Restaurant',
        waste_type TEXT NOT NULL,
        quantity_kg REAL NOT NULL DEFAULT 0,
        frequency TEXT NOT NULL DEFAULT 'Weekly',
        pickup_window TEXT,
        city TEXT NOT NULL,
        district TEXT,
        address TEXT,
        latitude REAL,
        longitude REAL,
        contact_name TEXT,
        contact_email TEXT,
        contact_phone TEXT,
        notes TEXT,
        extra_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        is_active INTEGER NOT NULL DEFAULT 1
      );
    `);
    // seed
    const stmt = db.prepare(`INSERT INTO listings
      (org_name, org_type, waste_type, quantity_kg, frequency, pickup_window, city, district, address, contact_name, contact_email, contact_phone, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    stmt.run(['Green Bowl Restaurant','Restaurant','Vegetable scraps',25,'Daily','09:00-11:00','Ulaanbaatar','Sukhbaatar','Seoul St 5','Enkh','enkh@example.com','+976-9911-2233','Clean veg only. No meat/oil contamination.']);
    stmt.run(['City Cafe','Cafe','Coffee grounds',8,'Weekly','15:00-18:00','Ulaanbaatar','Bayangol','Peace Ave 12','Tuya','tuya@example.com','+976-9900-1122','Dry grounds in paper sacks.']);
    stmt.free();
    persist();
  }
  return db;
}

function persist() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

function all(stmt, params = []) {
  const res = [];
  const q = db.prepare(stmt);
  q.bind(params);
  while (q.step()) res.push(q.getAsObject());
  q.free();
  return res;
}

function get(stmt, params = []) {
  const q = db.prepare(stmt);
  q.bind(params);
  const row = q.step() ? q.getAsObject() : null;
  q.free();
  return row;
}

module.exports = {
  WASTE_TYPES,
  CITIES,
  async createListing(input) {
    await ensureDb();
    const payload = {
      org_name: String(input.org_name || '').trim(),
      org_type: String(input.org_type || 'Restaurant').trim(),
      waste_type: String(input.waste_type || '').trim(),
      quantity_kg: Number(input.quantity_kg || 0),
      frequency: String(input.frequency || 'Weekly').trim(),
      pickup_window: String(input.pickup_window || '').trim(),
      city: String(input.city || '').trim(),
      district: String(input.district || '').trim(),
      address: String(input.address || '').trim(),
      contact_name: String(input.contact_name || '').trim(),
      contact_email: String(input.contact_email || '').trim(),
      contact_phone: String(input.contact_phone || '').trim(),
      notes: String(input.notes || '').trim(),
      extra_json: String(input.extra_json || '').trim(),
    };
    if (!payload.org_name) throw new Error('Organization name is required');
    if (!payload.waste_type) throw new Error('Waste type is required');
    if (!payload.city) throw new Error('City is required');

    const dbi = await ensureDb();
    const stmt = dbi.prepare(`INSERT INTO listings
      (org_name, org_type, waste_type, quantity_kg, frequency, pickup_window, city, district, address, contact_name, contact_email, contact_phone, notes, extra_json, created_at, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 1)`);
    stmt.run([payload.org_name, payload.org_type, payload.waste_type, payload.quantity_kg, payload.frequency, payload.pickup_window, payload.city, payload.district, payload.address, payload.contact_name, payload.contact_email, payload.contact_phone, payload.notes, payload.extra_json]);
    stmt.free();
    persist();
    // return last inserted id
    const row = get("SELECT max(id) as id FROM listings");
    return row.id;
  },
  async getListing(id) {
    await ensureDb();
    return get('SELECT * FROM listings WHERE id = ? AND is_active = 1', [id]);
  },
  async deleteListing(id) {
    await ensureDb();
    db.run('UPDATE listings SET is_active = 0 WHERE id = ?', [id]);
    persist();
  },
  async searchListings(filters) {
    await ensureDb();
    const clauses = ['is_active = 1'];
    const params = [];
    if (filters.waste_type) { clauses.push('waste_type LIKE ?'); params.push('%' + filters.waste_type + '%'); }
    if (filters.city) { clauses.push('city = ?'); params.push(filters.city); }
    if (filters.district) { clauses.push('district = ?'); params.push(filters.district); }
    if (filters.q) { clauses.push('(org_name LIKE ? OR notes LIKE ? OR address LIKE ?)'); params.push('%'+filters.q+'%', '%'+filters.q+'%', '%'+filters.q+'%'); }
    const sql = `SELECT * FROM listings WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC`;
    return all(sql, params);
  }
};
