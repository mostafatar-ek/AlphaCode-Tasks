const router = require('express').Router();
const { db } = require('../db');
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, async (req, res) => {
  try {
    const all = await db.notifications.findAsync({ user_id: req.userId }).sort({ created_at: -1 });
    const notifications = all.slice(0, 20).map(n => ({
      id: n._id, type: n.type, message: n.message, link: n.link, read: n.read, created_at: n.created_at,
    }));
    const unread = await db.notifications.countAsync({ user_id: req.userId, read: false });
    res.json({ notifications, unread });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/read-all', authenticate, async (req, res) => {
  try {
    await db.notifications.updateAsync({ user_id: req.userId, read: false }, { $set: { read: true } }, { multi: true });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/:id/read', authenticate, async (req, res) => {
  try {
    await db.notifications.updateAsync({ _id: req.params.id, user_id: req.userId }, { $set: { read: true } });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
