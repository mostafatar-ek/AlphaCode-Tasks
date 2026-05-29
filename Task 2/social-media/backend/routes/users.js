const express = require('express');
const { db, normalize } = require('../db');
const { authenticate, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Search users
router.get('/search', optionalAuth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json([]);
    const re = new RegExp(q, 'i');
    const docs = await db.users.findAsync({ $or: [{ name: re }, { username: re }] });
    res.json(docs.slice(0, 10).map(d => ({
      id: d._id, name: d.name, username: d.username, bio: d.bio,
    })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get user profile
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const doc = await db.users.findOneAsync({ _id: req.params.id });
    if (!doc) return res.status(404).json({ error: 'User not found' });

    const [followers, following, postCount] = await Promise.all([
      db.follows.countAsync({ following_id: doc._id }),
      db.follows.countAsync({ follower_id:  doc._id }),
      db.posts.countAsync({ user_id: doc._id }),
    ]);

    let is_following = false;
    if (req.user) {
      const f = await db.follows.findOneAsync({ follower_id: req.user.id, following_id: doc._id });
      is_following = !!f;
    }

    res.json({
      id: doc._id, name: doc.name, username: doc.username,
      bio: doc.bio, created_at: doc.created_at,
      followers, following, post_count: postCount,
      is_following, is_me: req.user?.id === doc._id,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Update own profile
router.put('/me', authenticate, async (req, res) => {
  try {
    const { name, bio } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (bio  !== undefined) updates.bio  = bio;
    await db.users.updateAsync({ _id: req.user.id }, { $set: updates });
    const doc = await db.users.findOneAsync({ _id: req.user.id });
    res.json(normalize(doc));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Follow a user
router.post('/:id/follow', authenticate, async (req, res) => {
  try {
    if (req.params.id === req.user.id)
      return res.status(400).json({ error: 'You cannot follow yourself' });

    const target = await db.users.findOneAsync({ _id: req.params.id });
    if (!target) return res.status(404).json({ error: 'User not found' });

    const existing = await db.follows.findOneAsync({ follower_id: req.user.id, following_id: req.params.id });
    if (existing) return res.status(409).json({ error: 'Already following' });

    await db.follows.insertAsync({ follower_id: req.user.id, following_id: req.params.id, created_at: new Date().toISOString() });
    res.json({ message: 'Followed successfully' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Unfollow a user
router.delete('/:id/follow', authenticate, async (req, res) => {
  try {
    await db.follows.removeAsync({ follower_id: req.user.id, following_id: req.params.id }, {});
    res.json({ message: 'Unfollowed successfully' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get followers list
router.get('/:id/followers', optionalAuth, async (req, res) => {
  try {
    const follows = await db.follows.findAsync({ following_id: req.params.id });
    const users   = await Promise.all(follows.map(f => db.users.findOneAsync({ _id: f.follower_id })));
    res.json(users.filter(Boolean).map(u => ({ id: u._id, name: u.name, username: u.username, bio: u.bio })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get following list
router.get('/:id/following', optionalAuth, async (req, res) => {
  try {
    const follows = await db.follows.findAsync({ follower_id: req.params.id });
    const users   = await Promise.all(follows.map(f => db.users.findOneAsync({ _id: f.following_id })));
    res.json(users.filter(Boolean).map(u => ({ id: u._id, name: u.name, username: u.username, bio: u.bio })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
