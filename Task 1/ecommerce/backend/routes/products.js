const express = require('express');
const { db, normalize, normalizeAll } = require('../db');

const router = express.Router();

router.get('/categories', async (req, res) => {
  try {
    const docs = await db.products.findAsync({});
    const cats = [...new Set(docs.map(d => d.category))].sort();
    res.json(cats);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/', async (req, res) => {
  try {
    const { category, search, sort } = req.query;
    let query = {};
    if (category) query.category = category;

    let docs = await db.products.findAsync(query);

    if (search) {
      const re = new RegExp(search, 'i');
      docs = docs.filter(d => re.test(d.name) || re.test(d.description));
    }

    if (sort === 'price_asc')  docs.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') docs.sort((a, b) => b.price - a.price);
    else if (sort === 'name')  docs.sort((a, b) => a.name.localeCompare(b.name));

    res.json(normalizeAll(docs));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const doc = await db.products.findOneAsync({ _id: req.params.id });
    if (!doc) return res.status(404).json({ error: 'Product not found' });
    res.json(normalize(doc));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
