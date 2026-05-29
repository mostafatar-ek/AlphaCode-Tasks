const router = require('express').Router();
const { db, normalize, normalizeAll } = require('../db');
const { authenticate } = require('../middleware/auth');

async function checkAccess(projectId, userId, ownerOnly = false) {
  const project = await db.projects.findOneAsync({ _id: projectId });
  if (!project) return { error: 'Project not found', status: 404 };
  if (!project.members.includes(userId)) return { error: 'Access denied', status: 403 };
  if (ownerOnly && project.owner_id !== userId) return { error: 'Owner only', status: 403 };
  return { project };
}

// List projects for current user
router.get('/', authenticate, async (req, res) => {
  try {
    const projects = await db.projects.findAsync({ members: req.userId }).sort({ created_at: -1 });
    const enriched = await Promise.all(projects.map(async p => {
      const taskCount = await db.tasks.countAsync({ project_id: p._id });
      return { ...normalize(p), task_count: taskCount, member_count: p.members.length };
    }));
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Create project
router.post('/', authenticate, async (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Project name required' });
  try {
    const project = await db.projects.insertAsync({
      name: name.trim(),
      description: description?.trim() || '',
      owner_id: req.userId,
      members: [req.userId],
      created_at: new Date().toISOString(),
    });
    res.json(normalize(project));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Get project with tasks + members
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });

    const [members, tasks] = await Promise.all([
      db.users.findAsync({ _id: { $in: project.members } }),
      db.tasks.findAsync({ project_id: project._id }).sort({ created_at: 1 }),
    ]);

    const memberMap = {};
    members.forEach(m => { memberMap[m._id] = { id: m._id, name: m.name, email: m.email }; });

    const enrichedTasks = await Promise.all(tasks.map(async t => {
      const commentCount = await db.comments.countAsync({ task_id: t._id });
      return {
        id: t._id, title: t.title, description: t.description, status: t.status,
        assignee: t.assignee_id ? (memberMap[t.assignee_id] || null) : null,
        assignee_id: t.assignee_id, created_by: t.created_by,
        created_at: t.created_at, updated_at: t.updated_at, comment_count: commentCount,
      };
    }));

    res.json({
      ...normalize(project),
      members: Object.values(memberMap),
      tasks: enrichedTasks,
      is_owner: project.owner_id === req.userId,
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Update project
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId, true);
    if (error) return res.status(status).json({ error });
    const { name, description } = req.body;
    const update = {};
    if (name?.trim()) update.name = name.trim();
    if (description !== undefined) update.description = description.trim();
    await db.projects.updateAsync({ _id: req.params.id }, { $set: update });
    const updated = await db.projects.findOneAsync({ _id: req.params.id });
    res.json(normalize(updated));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Delete project
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId, true);
    if (error) return res.status(status).json({ error });
    const tasks = await db.tasks.findAsync({ project_id: req.params.id });
    await Promise.all([
      ...tasks.map(t => db.comments.removeAsync({ task_id: t._id }, { multi: true })),
      db.tasks.removeAsync({ project_id: req.params.id }, { multi: true }),
      db.notifications.removeAsync({ project_id: req.params.id }, { multi: true }),
    ]);
    await db.projects.removeAsync({ _id: req.params.id }, {});
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Add member by email
router.post('/:id/members', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId, true);
    if (error) return res.status(status).json({ error });
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    const user = await db.users.findOneAsync({ email: email.toLowerCase().trim() });
    if (!user) return res.status(404).json({ error: 'No user found with that email' });
    if (project.members.includes(user._id)) return res.status(409).json({ error: 'Already a member' });
    await db.projects.updateAsync({ _id: req.params.id }, { $addToSet: { members: user._id } });
    await db.notifications.insertAsync({
      user_id: user._id, type: 'member_added',
      message: `You were added to project "${project.name}"`,
      link: `/project.html?id=${req.params.id}`,
      read: false, project_id: req.params.id,
      created_at: new Date().toISOString(),
    });
    req.app.get('io').to(`user:${user._id}`).emit('notification', {
      message: `You were added to project "${project.name}"`,
    });
    res.json({ id: user._id, name: user.name, email: user.email });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Remove member
router.delete('/:id/members/:userId', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId, true);
    if (error) return res.status(status).json({ error });
    if (req.params.userId === project.owner_id) return res.status(400).json({ error: 'Cannot remove project owner' });
    const newMembers = project.members.filter(m => m !== req.params.userId);
    await db.projects.updateAsync({ _id: req.params.id }, { $set: { members: newMembers } });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Create task under project
router.post('/:id/tasks', authenticate, async (req, res) => {
  try {
    const { project, error, status } = await checkAccess(req.params.id, req.userId);
    if (error) return res.status(status).json({ error });
    const { title, description, taskStatus, assignee_id } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'Title required' });
    const validStatuses = ['todo', 'in_progress', 'done'];
    const finalStatus = validStatuses.includes(taskStatus) ? taskStatus : 'todo';
    if (assignee_id && !project.members.includes(assignee_id))
      return res.status(400).json({ error: 'Assignee must be a project member' });

    const task = await db.tasks.insertAsync({
      project_id: req.params.id,
      title: title.trim(),
      description: description?.trim() || '',
      status: finalStatus,
      assignee_id: assignee_id || null,
      created_by: req.userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    if (assignee_id && assignee_id !== req.userId) {
      await db.notifications.insertAsync({
        user_id: assignee_id, type: 'task_assigned',
        message: `You were assigned "${task.title}" in "${project.name}"`,
        link: `/task.html?id=${task._id}`,
        read: false, project_id: project._id,
        created_at: new Date().toISOString(),
      });
      req.app.get('io').to(`user:${assignee_id}`).emit('notification', {
        message: `You were assigned "${task.title}"`,
      });
    }

    const assignee = assignee_id ? await db.users.findOneAsync({ _id: assignee_id }) : null;
    const enriched = {
      id: task._id, title: task.title, description: task.description, status: task.status,
      assignee: assignee ? { id: assignee._id, name: assignee.name, email: assignee.email } : null,
      assignee_id: task.assignee_id, created_by: task.created_by,
      created_at: task.created_at, updated_at: task.updated_at, comment_count: 0,
    };
    req.app.get('io').to(`project:${req.params.id}`).emit('task:created', enriched);
    res.json(enriched);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
