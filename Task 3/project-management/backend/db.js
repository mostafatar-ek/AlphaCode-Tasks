const Datastore = require('@seald-io/nedb');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

function d(name) {
  return new Datastore({ filename: path.join(dataDir, name), autoload: true });
}

const db = {
  users:         d('users.db'),
  projects:      d('projects.db'),
  tasks:         d('tasks.db'),
  comments:      d('comments.db'),
  notifications: d('notifications.db'),
};

db.users.ensureIndex({ fieldName: 'email', unique: true });

function normalize(doc) {
  if (!doc) return null;
  const { _id, password, ...rest } = doc;
  return { id: _id, ...rest };
}

function normalizeAll(docs) {
  return docs.map(normalize);
}

module.exports = { db, normalize, normalizeAll };
