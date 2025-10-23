/**
 * Waste-to-Soil MVP
 * Express + EJS + better-sqlite3 (SQLite)
 * Features:
 *  - Restaurants can post food-waste listings (type, quantity, freq, time window, location, contact)
 *  - Soil/compost users can browse & filter by waste type and location
 *  - Public JSON API for listings
 *  - Simple delete with ADMIN_KEY (optional)
 */
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const helmet = require('helmet');
const path = require('path');
const db = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || null;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(helmet());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Home: list + filters
app.get('/', async (req, res) => {
  const { q, waste_type, city, district } = req.query;
  const filters = { q, waste_type, city, district };
  const listings = await db.searchListings(filters);
  const meta = {
    total: listings.length,
    filters
  };
  res.render('index', { listings, meta, filters, WASTE_TYPES: db.WASTE_TYPES, CITIES: db.CITIES });
});

// Form to create listing
app.get('/post', async (req, res) => {
  res.render('post', { WASTE_TYPES: db.WASTE_TYPES, CITIES: db.CITIES });
});

// Create listing
app.post('/post', async (req, res) => {
  try {
    const id = await db.createListing(req.body);
    res.redirect(`/listings/${id}`);
  } catch (e) {
    console.error(e);
    res.status(400).send('Invalid input: ' + e.message);
  }
});

// Detail page
app.get('/listings/:id', async (req, res) => {
  const id = Number(req.params.id);
  const item = await db.getListing(id);
  if (!item) return res.status(404).send('Not found');
  res.render('detail', { item });
});

// Delete (simple)
app.post('/listings/:id/delete', async (req, res) => {
  if (!ADMIN_KEY || req.body.key !== ADMIN_KEY) {
    return res.status(403).send('Forbidden');
  }
  const id = Number(req.params.id);
  await db.deleteListing(id);
  res.redirect('/');
});

// JSON API
app.get('/api/listings', (req, res) => {
  const { q, waste_type, city, district } = req.query;
  const filters = { q, waste_type, city, district };
  db.searchListings(filters).then(data=>res.json({ data }));
});

app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Waste-to-Soil running at http://localhost:${PORT}`);
});
