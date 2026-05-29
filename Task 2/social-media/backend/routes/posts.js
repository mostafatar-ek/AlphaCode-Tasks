const express = require('express');
const { db } = require('../db');
const { authenticate, optionalAuth } = require('../middleware/auth');

const router = express.Router();

async function enrichPost(post, currentUserId) {
  const [author, commentCount] = await Promise.all([
    db.users.findOneAsync({ _id: post.user_id }),
    db.comments.countAsync({ post_id: post._id }),
  ]);
  const likes = post.likes || [];
  return {
    id:           post._id,
    content:      post.content,
    created_at:   post.created_at,
    likes:        likes.length,
    liked_by_me:  currentUserId ? likes.includes(currentUserId) : false,
    comment_count: commentCount,
    author: author ? { id: author._id, name: author.name, username: author.username } : null,
  };
}

// Feed: posts from followed users + own posts
router.get('/feed', authenticate, async (req, res) => {
  try {
    const follows = await db.follows.findAsync({ follower_id: req.user.id });
    const ids     = [req.user.id, ...follows.map(f => f.following_id)];
    const posts   = await db.posts.findAsync({ user_id: { $in: ids } });
    posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const enriched = await Promise.all(posts.map(p => enrichPost(p, req.user.id)));
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Explore: all posts
router.get('/explore', optionalAuth, async (req, res) => {
  try {
    const posts = await db.posts.findAsync({});
    posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const enriched = await Promise.all(posts.map(p => enrichPost(p, req.user?.id)));
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Posts by a specific user
router.get('/user/:userId', optionalAuth, async (req, res) => {
  try {
    const posts = await db.posts.findAsync({ user_id: req.params.userId });
    posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const enriched = await Promise.all(posts.map(p => enrichPost(p, req.user?.id)));
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get single post
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const post = await db.posts.findOneAsync({ _id: req.params.id });
    if (!post) return res.status(404).json({ error: 'Post not found' });
    res.json(await enrichPost(post, req.user?.id));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Create post
router.post('/', authenticate, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });
    if (content.length > 500) return res.status(400).json({ error: 'Post too long (max 500 chars)' });

    const post = await db.posts.insertAsync({
      user_id:    req.user.id,
      content:    content.trim(),
      likes:      [],
      created_at: new Date().toISOString(),
    });
    res.status(201).json(await enrichPost(post, req.user.id));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Delete post
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const post = await db.posts.findOneAsync({ _id: req.params.id });
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.user_id !== req.user.id) return res.status(403).json({ error: 'Not your post' });

    await Promise.all([
      db.posts.removeAsync({ _id: req.params.id }, {}),
      db.comments.removeAsync({ post_id: req.params.id }, { multi: true }),
    ]);
    res.json({ message: 'Post deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Like / unlike
router.post('/:id/like', authenticate, async (req, res) => {
  try {
    const post = await db.posts.findOneAsync({ _id: req.params.id });
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const likes = post.likes || [];
    if (likes.includes(req.user.id)) {
      await db.posts.updateAsync({ _id: req.params.id }, { $set: { likes: likes.filter(id => id !== req.user.id) } });
      return res.json({ liked: false, likes: likes.length - 1 });
    }
    await db.posts.updateAsync({ _id: req.params.id }, { $set: { likes: [...likes, req.user.id] } });
    res.json({ liked: true, likes: likes.length + 1 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get comments
router.get('/:id/comments', optionalAuth, async (req, res) => {
  try {
    const comments = await db.comments.findAsync({ post_id: req.params.id });
    comments.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const enriched = await Promise.all(comments.map(async c => {
      const author = await db.users.findOneAsync({ _id: c.user_id });
      return {
        id: c._id, content: c.content, created_at: c.created_at,
        is_mine: req.user?.id === c.user_id,
        author: author ? { id: author._id, name: author.name, username: author.username } : null,
      };
    }));
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Add comment
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Comment cannot be empty' });

    const post = await db.posts.findOneAsync({ _id: req.params.id });
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const doc = await db.comments.insertAsync({
      post_id:    req.params.id,
      user_id:    req.user.id,
      content:    content.trim(),
      created_at: new Date().toISOString(),
    });
    const author = await db.users.findOneAsync({ _id: req.user.id });
    res.status(201).json({
      id: doc._id, content: doc.content, created_at: doc.created_at, is_mine: true,
      author: { id: author._id, name: author.name, username: author.username },
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Delete comment
router.delete('/:postId/comments/:commentId', authenticate, async (req, res) => {
  try {
    const comment = await db.comments.findOneAsync({ _id: req.params.commentId });
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== req.user.id) return res.status(403).json({ error: 'Not your comment' });
    await db.comments.removeAsync({ _id: req.params.commentId }, {});
    res.json({ message: 'Comment deleted' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
