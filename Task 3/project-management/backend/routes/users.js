const router = require('express').Router();
const { db } = require('../db');
const { authenticate } = require('../middleware/auth');

router.get('/search', authenticate, async (req, res) => {
  try {
    const q = req.query.q?.trim();
    if (!q) return res.json([]);
    const regex = new RegExp(q, 'i');
    const users = await db.users.findAsync({
      $or: [{ name: regex }, { email: regex }],
      _id: { $ne: req.userId },
    });
    res.json(users.slice(0, 10).map(u => ({ id: u._id, name: u.name, email: u.email })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
