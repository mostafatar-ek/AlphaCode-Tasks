const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { db, normalize } = require('../db');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { name, username, email, password } = req.body;
    if (!name || !username || !email || !password)
      return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (!/^[a-z0-9_]+$/i.test(username))
      return res.status(400).json({ error: 'Username can only contain letters, numbers, and underscores' });

    const [emailExists, userExists] = await Promise.all([
      db.users.findOneAsync({ email }),
      db.users.findOneAsync({ username: username.toLowerCase() }),
    ]);
    if (emailExists) return res.status(409).json({ error: 'Email already registered' });
    if (userExists)  return res.status(409).json({ error: 'Username already taken' });

    const doc = await db.users.insertAsync({
      name,
      username: username.toLowerCase(),
      email,
      password: bcrypt.hashSync(password, 10),
      bio: '',
      created_at: new Date().toISOString(),
    });
    const user  = { id: doc._id, name: doc.name, username: doc.username, email: doc.email };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: 'Email and password are required' });

    const doc = await db.users.findOneAsync({ email });
    if (!doc || !bcrypt.compareSync(password, doc.password))
      return res.status(401).json({ error: 'Invalid email or password' });

    const user  = { id: doc._id, name: doc.name, username: doc.username, email: doc.email };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const doc = await db.users.findOneAsync({ _id: req.user.id });
    if (!doc) return res.status(404).json({ error: 'User not found' });
    res.json(normalize(doc));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
