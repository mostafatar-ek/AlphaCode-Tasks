const Datastore = require('@seald-io/nedb');
const path = require('path');

require('fs').mkdirSync(path.join(__dirname, 'data'), { recursive: true });

const d = p => new Datastore({ filename: path.join(__dirname, 'data', p), autoload: true });

const db = {
  users:    d('users.db'),
  posts:    d('posts.db'),
  comments: d('comments.db'),
  follows:  d('follows.db'),
};

db.users.ensureIndexAsync({ fieldName: 'email',    unique: true });
db.users.ensureIndexAsync({ fieldName: 'username', unique: true });
db.follows.ensureIndexAsync({ fieldName: 'follower_id' });
db.follows.ensureIndexAsync({ fieldName: 'following_id' });
db.posts.ensureIndexAsync({ fieldName: 'user_id' });
db.comments.ensureIndexAsync({ fieldName: 'post_id' });

function normalize(doc) {
  if (!doc) return null;
  const { _id, password, ...rest } = doc;
  return { id: _id, ...rest };
}
function normalizeAll(docs) { return docs.map(normalize); }

module.exports = { db, normalize, normalizeAll };
