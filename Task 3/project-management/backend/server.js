const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./middleware/auth');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));
app.set('io', io);

app.use('/api/auth',          require('./routes/auth'));
app.use('/api/projects',      require('./routes/projects'));
app.use('/api/tasks',         require('./routes/tasks'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/users',         require('./routes/users'));

io.on('connection', socket => {
  socket.on('auth', token => {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      socket.userId = payload.id;
      socket.join(`user:${payload.id}`);
    } catch {}
  });
  socket.on('join:project', projectId => socket.join(`project:${projectId}`));
  socket.on('leave:project', projectId => socket.leave(`project:${projectId}`));
  socket.on('join:task',    taskId    => socket.join(`task:${taskId}`));
  socket.on('leave:task',   taskId    => socket.leave(`task:${taskId}`));
});

server.listen(5000, () => console.log('Project Management server running on http://localhost:5000'));
