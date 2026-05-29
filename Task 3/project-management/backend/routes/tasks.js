const router = require('express').Router();
const { db } = require('../db');
const { authenticate } = require('../middleware/auth');

async function checkTaskAccess(taskId, userId) {
  const task = await db.tasks.findOneAsync({ _id: taskId });
  if (!task) return { error: 'Task not found', status: 404 };
  const project = await db.projects.findOneAsync({ _id: task.project_id });
  if (!project) return { error: 'Project not found', status: 404 };
  if (!project.members.includes(userId)) return { error: 'Access denied', status: 403 };
  return { task, project };
}

// Get task with comments and members
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { task, project, error, status } = await checkTaskAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });

    const [comments, members] = await Promise.all([
      db.comments.findAsync({ task_id: task._id }).sort({ created_at: 1 }),
      db.users.findAsync({ _id: { $in: project.members } }),
    ]);

    const memberMap = {};
    members.forEach(m => { memberMap[m._id] = { id: m._id, name: m.name, email: m.email }; });

    const enrichedComments = comments.map(c => ({
      id: c._id, content: c.content, created_at: c.created_at,
      is_mine: c.user_id === req.userId,
      author: memberMap[c.user_id] || { id: c.user_id, name: 'Unknown', email: '' },
    }));

    res.json({
      id: task._id, title: task.title, description: task.description, status: task.status,
      assignee: task.assignee_id ? (memberMap[task.assignee_id] || null) : null,
      assignee_id: task.assignee_id, created_by: task.created_by,
      created_at: task.created_at, updated_at: task.updated_at,
      project_id: task.project_id, project_name: project.name,
      is_owner: project.owner_id === req.userId,
      can_delete: task.created_by === req.userId || project.owner_id === req.userId,
      members: Object.values(memberMap),
      comments: enrichedComments,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Update task
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { task, project, error, status } = await checkTaskAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });

    const { title, description, status: newStatus, assignee_id } = req.body;
    const validStatuses = ['todo', 'in_progress', 'done'];
    const update = { updated_at: new Date().toISOString() };
    if (title?.trim()) update.title = title.trim();
    if (description !== undefined) update.description = description.trim();
    if (newStatus && validStatuses.includes(newStatus)) update.status = newStatus;

    if (assignee_id !== undefined) {
      if (assignee_id && !project.members.includes(assignee_id))
        return res.status(400).json({ error: 'Assignee must be a project member' });
      if (assignee_id && assignee_id !== task.assignee_id && assignee_id !== req.userId) {
        await db.notifications.insertAsync({
          user_id: assignee_id, type: 'task_assigned',
          message: `You were assigned "${update.title || task.title}" in "${project.name}"`,
          link: `/task.html?id=${task._id}`,
          read: false, project_id: project._id,
          created_at: new Date().toISOString(),
        });
        req.app.get('io').to(`user:${assignee_id}`).emit('notification', {
          message: `You were assigned "${update.title || task.title}"`,
        });
      }
      update.assignee_id = assignee_id || null;
    }

    await db.tasks.updateAsync({ _id: req.params.id }, { $set: update });
    const updated = await db.tasks.findOneAsync({ _id: req.params.id });
    const [members] = await Promise.all([db.users.findAsync({ _id: { $in: project.members } })]);
    const memberMap = {};
    members.forEach(m => { memberMap[m._id] = { id: m._id, name: m.name, email: m.email }; });

    const enriched = {
      id: updated._id, title: updated.title, description: updated.description, status: updated.status,
      assignee: updated.assignee_id ? (memberMap[updated.assignee_id] || null) : null,
      assignee_id: updated.assignee_id, created_by: updated.created_by,
      created_at: updated.created_at, updated_at: updated.updated_at,
      project_id: updated.project_id,
    };
    req.app.get('io').to(`project:${updated.project_id}`).emit('task:updated', enriched);
    req.app.get('io').to(`task:${req.params.id}`).emit('task:updated', enriched);
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Delete task
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { task, project, error, status } = await checkTaskAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });
    if (task.created_by !== req.userId && project.owner_id !== req.userId)
      return res.status(403).json({ error: 'Only task creator or project owner can delete' });
    await Promise.all([
      db.tasks.removeAsync({ _id: req.params.id }, {}),
      db.comments.removeAsync({ task_id: req.params.id }, { multi: true }),
    ]);
    req.app.get('io').to(`project:${task.project_id}`).emit('task:deleted', { id: req.params.id, project_id: task.project_id });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Add comment
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { task, project, error, status } = await checkTaskAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Comment content required' });
    const user = await db.users.findOneAsync({ _id: req.userId });
    const comment = await db.comments.insertAsync({
      task_id: req.params.id, user_id: req.userId,
      content: content.trim(), created_at: new Date().toISOString(),
    });
    const enriched = {
      id: comment._id, content: comment.content, created_at: comment.created_at,
      is_mine: true,
      author: user ? { id: user._id, name: user.name, email: user.email } : null,
    };
    if (task.assignee_id && task.assignee_id !== req.userId) {
      await db.notifications.insertAsync({
        user_id: task.assignee_id, type: 'comment_added',
        message: `${user?.name || 'Someone'} commented on "${task.title}"`,
        link: `/task.html?id=${task._id}`,
        read: false, project_id: project._id,
        created_at: new Date().toISOString(),
      });
      req.app.get('io').to(`user:${task.assignee_id}`).emit('notification', {
        message: `${user?.name || 'Someone'} commented on "${task.title}"`,
      });
    }
    req.app.get('io').to(`task:${req.params.id}`).emit('comment:added', enriched);
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Delete comment
router.delete('/:id/comments/:commentId', authenticate, async (req, res) => {
  try {
    const { error, status } = await checkTaskAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });
    const comment = await db.comments.findOneAsync({ _id: req.params.commentId, task_id: req.params.id });
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== req.userId) return res.status(403).json({ error: 'Not your comment' });
    await db.comments.removeAsync({ _id: req.params.commentId }, {});
    req.app.get('io').to(`task:${req.params.id}`).emit('comment:deleted', { id: req.params.commentId });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
