/**
 * Importer generated 2025-10-17T00:25:07.354964Z
 * Reads CSVs from ./examples and inserts into the listings table using heuristic mapping.
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const Papa = require('papaparse');
const db = new Database(path.join(__dirname, 'data.sqlite'));

const MAPPING = {};
const EXTRA_COLS = [];

function readCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const parsed = Papa.parse(content, { header: true, skipEmptyLines: true });
  return parsed.data;
}

function toNumber(v) {
  if (v === null || v === undefined) return null;
  const n = Number(String(v).replace(/[^0-9.\-]/g,''));
  return Number.isFinite(n) ? n : null;
}

function normalize(row) {
  const out = {
    org_name: row[MAPPING.org_name] || null,
    org_type: row[MAPPING.org_type] || 'Restaurant',
    waste_type: row[MAPPING.waste_type] || null,
    quantity_kg: toNumber(row[MAPPING.quantity_kg]) ?? 0,
    frequency: row[MAPPING.frequency] || 'Weekly',
    pickup_window: row[MAPPING.pickup_window] || null,
    city: row[MAPPING.city] || 'Ulaanbaatar',
    district: row[MAPPING.district] || null,
    address: row[MAPPING.address] || null,
    contact_name: row[MAPPING.contact_name] || null,
    contact_email: row[MAPPING.contact_email] || null,
    contact_phone: row[MAPPING.contact_phone] || null,
    notes: row[MAPPING.notes] || null,
    extra_json: JSON.stringify(Object.fromEntries(EXTRA_COLS.map(k => [k, row[k]])))
  };
  return out;
}

function main() {
  db.exec(`ALTER TABLE listings ADD COLUMN extra_json TEXT DEFAULT '{}'`);
  const insert = db.prepare(`INSERT INTO listings
    (org_name, org_type, waste_type, quantity_kg, frequency, pickup_window, city, district, address, contact_name, contact_email, contact_phone, notes, extra_json)
    VALUES (@org_name, @org_type, @waste_type, @quantity_kg, @frequency, @pickup_window, @city, @district, @address, @contact_name, @contact_email, @contact_phone, @notes, @extra_json)`);

  const examplesDir = path.join(__dirname, 'examples');
  if (!fs.existsSync(examplesDir)) {
    console.error('No ./examples directory found. Place CSVs in ./examples');
    process.exit(1);
  }
  const files = fs.readdirSync(examplesDir).filter(f => f.toLowerCase().endsWith('.csv'));
  if (files.length === 0) {
    console.error('No CSV files found in ./examples');
    process.exit(1);
  }
  const t = db.transaction((rows) => rows.forEach(r => insert.run(r)));
  let total = 0;
  for (const f of files) {
    const p = path.join(examplesDir, f);
    const data = readCsv(p).map(normalize);
    t(data);
    total += data.length;
    console.log('Imported', data.length, f);
  }
  console.log('Done. Rows inserted:', total);
}

try { main(); } catch (e) { console.error(e.message); }
