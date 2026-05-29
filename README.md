# AlphaCode Tasks

CodeAlpha Full Stack Development Internship Projects.

---

## Task 1 — Simple E-commerce Store

A full-stack e-commerce application built with Express.js (Node.js) + HTML/CSS/JS frontend.

### Features
- Product listings with search, category filter, and sort
- Product detail page with quantity picker
- Shopping cart with quantity management
- Order processing with shipping address
- User registration & login (JWT auth)
- NeDB embedded database (no setup required)

### Tech Stack
- **Backend:** Node.js, Express.js, @seald-io/nedb, bcryptjs, jsonwebtoken
- **Frontend:** HTML5, CSS3, Vanilla JavaScript

### Running Task 1
```bash
cd "Task 1/ecommerce/backend"
npm install
npm run dev
```
Open http://localhost:3000

---

## Task 2 — Social Media Platform

A mini social media app called **SocialHub** built with Express.js + HTML/CSS/JS frontend.

### Features
- User registration & login with JWT authentication
- Home feed showing posts from followed users
- Explore page showing all public posts
- Create, like, and comment on posts
- User profiles with bio, post count, followers & following
- Follow / unfollow system
- Clickable follower/following lists
- Edit profile (name & bio)
- Live user search with debouncing
- "Who to follow" suggestions widget
- Delete own posts and comments

### Tech Stack
- **Backend:** Node.js, Express.js, @seald-io/nedb, bcryptjs, jsonwebtoken, cors
- **Frontend:** HTML5, CSS3, Vanilla JavaScript

### Running Task 2
```bash
cd "Task 2/social-media/backend"
npm install
npm run dev
```
Open http://localhost:4000

---

## Task 3 — Project Management Tool

A real-time project and task tracking app called **TaskFlow** built with Express.js + Socket.IO + HTML/CSS/JS frontend.

### Features
- User registration & login with JWT authentication
- Create and manage projects with member invitations
- Create, assign, and track tasks within projects
- Real-time updates via Socket.IO (task changes, notifications)
- Per-user notification system
- Project and task detail pages
- User directory and profile management

### Tech Stack
- **Backend:** Node.js, Express.js, @seald-io/nedb, bcryptjs, jsonwebtoken, socket.io, cors
- **Frontend:** HTML5, CSS3, Vanilla JavaScript

### Running Task 3
```bash
cd "Task 3/project-management/backend"
npm install
npm run dev
```
Open http://localhost:5000
