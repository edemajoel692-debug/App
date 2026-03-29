/**
 * J&G Uganda Messenger — Backend Server
 * Node.js + Express + Socket.io
 *
 * Deploy to: Railway, Render, DigitalOcean, Heroku, or any VPS
 * SMS OTP: Africa's Talking (africastalking.com) — supports Uganda +256
 */

require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const multer     = require('multer');
const path       = require('path');
const fs         = require('fs');
const { v4: uuidv4 } = require('uuid');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');

// ─── INIT ────────────────────────────────────────────────────
const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: {
    origin: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(','),
    methods: ['GET', 'POST'],
    credentials: true
  },
  maxHttpBufferSize: 20 * 1024 * 1024 // 20MB for media
});

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'jg-dev-secret-change-in-production';

// ─── AFRICA'S TALKING (SMS OTP) ──────────────────────────────
let SMS = null;
try {
  const AfricasTalking = require('africastalking');
  const at = AfricasTalking({
    apiKey:   process.env.AT_API_KEY   || 'test',
    username: process.env.AT_USERNAME  || 'sandbox'
  });
  SMS = at.SMS;
  console.log('✅ Africa\'s Talking SMS initialized');
} catch(e) {
  console.warn('⚠️  Africa\'s Talking not configured. OTP will be logged to console only.');
}

// ─── STORAGE (In-Memory DB — replace with MongoDB/PostgreSQL for production) ──
const db = {
  users:    new Map(), // phone -> user object
  otps:     new Map(), // phone -> { code, expires, attempts }
  messages: new Map(), // chatId -> [messages]
  statuses: new Map(), // userId -> [statusItems]
  calls:    new Map(), // callId -> call object
  groups:   new Map(), // groupId -> group object
  blocked:  new Map(), // userId -> Set of blocked userIds
};

// ─── UPLOADS ─────────────────────────────────────────────────
const uploadDir = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename:    (req, file, cb) => cb(null, uuidv4() + path.extname(file.originalname))
});
const upload = multer({
  storage,
  limits: { fileSize: (parseInt(process.env.UPLOAD_MAX_MB) || 16) * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp4|webm|ogg|mp3|wav|pdf|doc|docx|txt|zip/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()));
  }
});

// ─── MIDDLEWARE ───────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(','),
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(uploadDir));
app.use(express.static(path.join(__dirname, '../frontend/public')));

// Rate limiter for OTP endpoint
const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  message: { error: 'Too many OTP requests. Please wait 10 minutes.' }
});

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// ─── HELPERS ─────────────────────────────────────────────────
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
function normalizePhone(phone) {
  // Normalize to international Uganda format: +256XXXXXXXXX
  phone = phone.replace(/\s+/g, '').replace(/[^+\d]/g, '');
  if (phone.startsWith('0')) phone = '+256' + phone.slice(1);
  if (phone.startsWith('256') && !phone.startsWith('+')) phone = '+' + phone;
  if (!phone.startsWith('+')) phone = '+256' + phone;
  return phone;
}
function chatId(a, b) {
  return [a, b].sort().join('_');
}
function sanitize(str) {
  return String(str).replace(/<[^>]*>/g, '').trim().slice(0, 2000);
}

// ─── API: SEND OTP ────────────────────────────────────────────
app.post('/api/auth/send-otp', otpLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone || '');
    if (!phone.match(/^\+256[0-9]{9}$/)) {
      return res.status(400).json({ error: 'Please enter a valid Uganda phone number (+256XXXXXXXXX)' });
    }

    const code = generateOTP();
    const expires = Date.now() + 10 * 60 * 1000; // 10 minutes

    db.otps.set(phone, { code, expires, attempts: 0 });

    const message = `Your J&G verification code is: ${code}\nValid for 10 minutes. Do not share this code.\n🇺🇬 J&G - Uganda's Messenger`;

    if (SMS && process.env.AT_API_KEY !== 'YOUR_AFRICASTALKING_API_KEY_HERE') {
      // ── REAL SMS via Africa's Talking ──
      await SMS.send({
        to:   [phone],
        from: process.env.AT_FROM || 'JG_APP',
        message
      });
      console.log(`📱 OTP SMS sent to ${phone}`);
    } else {
      // ── DEV MODE: log to console ──
      console.log(`\n========================================`);
      console.log(`📱 OTP for ${phone}: ${code}`);
      console.log(`========================================\n`);
    }

    res.json({
      success: true,
      message: `Verification code sent to ${phone}`,
      // In sandbox/dev mode, include the code for testing
      ...(process.env.AT_SANDBOX === 'true' || !process.env.AT_API_KEY ? { devCode: code } : {})
    });
  } catch (err) {
    console.error('OTP error:', err.message);
    res.status(500).json({ error: 'Failed to send OTP. Please try again.' });
  }
});

// ─── API: VERIFY OTP + REGISTER/LOGIN ────────────────────────
app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone || '');
    const code  = String(req.body.code || '').trim();

    const record = db.otps.get(phone);
    if (!record) return res.status(400).json({ error: 'No OTP found. Please request a new code.' });
    if (Date.now() > record.expires) {
      db.otps.delete(phone);
      return res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
    }
    record.attempts++;
    if (record.attempts > 5) {
      db.otps.delete(phone);
      return res.status(400).json({ error: 'Too many failed attempts. Please request a new code.' });
    }
    if (record.code !== code) {
      return res.status(400).json({ error: `Incorrect code. ${5 - record.attempts} attempts remaining.` });
    }

    db.otps.delete(phone);

    const isNewUser = !db.users.has(phone);
    if (isNewUser) {
      db.users.set(phone, {
        id:          uuidv4(),
        phone,
        name:        '',
        about:       'Hey there! I am using J&G 🇺🇬',
        avatar:      '',
        emoji:       '😊',
        online:      false,
        lastSeen:    null,
        createdAt:   new Date().toISOString(),
        locationOn:  true,
        district:    'Kampala',
      });
    }

    const user  = db.users.get(phone);
    const token = jwt.sign({ userId: user.id, phone }, JWT_SECRET, { expiresIn: '30d' });

    res.json({ success: true, token, user, isNewUser });
  } catch (err) {
    console.error('Verify OTP error:', err.message);
    res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
});

// ─── API: UPDATE PROFILE ──────────────────────────────────────
app.put('/api/profile', authMiddleware, (req, res) => {
  const user = db.users.get(req.user.phone);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const allowed = ['name','about','emoji','avatar','district','locationOn'];
  allowed.forEach(k => { if (req.body[k] !== undefined) user[k] = sanitize(String(req.body[k])); });
  user.locationOn = req.body.locationOn === true || req.body.locationOn === 'true';
  res.json({ success: true, user });
});

// ─── API: UPLOAD MEDIA ────────────────────────────────────────
app.post('/api/upload', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `${process.env.BASE_URL || ''}/uploads/${req.file.filename}`;
  res.json({ success: true, url, filename: req.file.filename, mimetype: req.file.mimetype, size: req.file.size });
});

// ─── API: GET CONTACTS ────────────────────────────────────────
app.get('/api/contacts', authMiddleware, (req, res) => {
  const me = db.users.get(req.user.phone);
  if (!me) return res.status(404).json({ error: 'User not found' });
  const contacts = [];
  db.users.forEach((u) => {
    if (u.phone !== req.user.phone) {
      contacts.push({
        id: u.id, phone: u.phone, name: u.name, emoji: u.emoji,
        about: u.about, online: u.online, lastSeen: u.lastSeen,
        district: u.district
      });
    }
  });
  res.json({ contacts });
});

// ─── API: GET MESSAGES ────────────────────────────────────────
app.get('/api/messages/:contactId', authMiddleware, (req, res) => {
  const me = db.users.get(req.user.phone);
  if (!me) return res.status(404).json({ error: 'User not found' });
  const cId = chatId(me.id, req.params.contactId);
  const msgs = db.messages.get(cId) || [];
  res.json({ messages: msgs });
});

// ─── API: GET/POST STATUSES ───────────────────────────────────
app.get('/api/statuses', authMiddleware, (req, res) => {
  const all = [];
  db.statuses.forEach((items, userId) => {
    const user = [...db.users.values()].find(u => u.id === userId);
    if (!user) return;
    // Filter: only show statuses < 7 days old
    const valid = items.filter(s => Date.now() - new Date(s.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000);
    if (valid.length) all.push({ user: { id: user.id, name: user.name, emoji: user.emoji, phone: user.phone }, statuses: valid });
  });
  res.json({ statuses: all });
});

app.post('/api/statuses', authMiddleware, (req, res) => {
  const me = db.users.get(req.user.phone);
  if (!me) return res.status(404).json({ error: 'User not found' });
  const item = {
    id:        uuidv4(),
    type:      req.body.type || 'text', // text | image | video
    content:   sanitize(req.body.content || ''),
    mediaUrl:  req.body.mediaUrl || null,
    bg:        req.body.bg || '#1a1e29',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 DAYS
    views:     [],
  };
  const existing = db.statuses.get(me.id) || [];
  existing.push(item);
  db.statuses.set(me.id, existing);
  io.emit('status:new', { userId: me.id, item });
  res.json({ success: true, item });
});

// ─── API: GROUP MANAGEMENT ────────────────────────────────────
app.post('/api/groups', authMiddleware, (req, res) => {
  const me = db.users.get(req.user.phone);
  if (!me) return res.status(404).json({ error: 'User not found' });
  const group = {
    id:          uuidv4(),
    name:        sanitize(req.body.name || 'New Group'),
    description: sanitize(req.body.description || ''),
    emoji:       req.body.emoji || '👥',
    admin:       me.id,
    members:     [me.id, ...(req.body.members || [])],
    createdAt:   new Date().toISOString(),
    inviteLink:  uuidv4(),
  };
  db.groups.set(group.id, group);
  res.json({ success: true, group });
});

app.get('/api/groups', authMiddleware, (req, res) => {
  const me = db.users.get(req.user.phone);
  if (!me) return res.status(404).json({ error: 'User not found' });
  const myGroups = [];
  db.groups.forEach(g => { if (g.members.includes(me.id)) myGroups.push(g); });
  res.json({ groups: myGroups });
});

// ─── CATCH-ALL: serve frontend ────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/public/index.html'));
});

// ─── SOCKET.IO ───────────────────────────────────────────────
const onlineUsers = new Map(); // socketId -> userId

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication required'));
  try {
    socket.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const { phone, userId } = socket.user;
  console.log(`🟢 ${phone} connected (${socket.id})`);

  // Mark user online
  onlineUsers.set(socket.id, userId);
  const user = db.users.get(phone);
  if (user) {
    user.online = true;
    user.lastSeen = new Date().toISOString();
  }
  socket.join(`user:${userId}`);
  io.emit('user:online', { userId, online: true });

  // ── SEND MESSAGE ────────────────────────────────────────────
  socket.on('message:send', (data, ack) => {
    try {
      const me = db.users.get(phone);
      if (!me) return;

      const msg = {
        id:        uuidv4(),
        from:      me.id,
        fromName:  me.name,
        fromEmoji: me.emoji,
        to:        data.to, // userId or groupId
        type:      data.type || 'text', // text|image|video|audio|document|location|sticker|gif
        content:   sanitize(data.content || ''),
        mediaUrl:  data.mediaUrl || null,
        mimeType:  data.mimeType || null,
        replyTo:   data.replyTo  || null,
        isGroup:   data.isGroup  || false,
        reactions: {},
        read:      false,
        delivered: false,
        deleted:   false,
        edited:    false,
        createdAt: new Date().toISOString(),
      };

      if (data.isGroup) {
        const group = db.groups.get(data.to);
        if (!group || !group.members.includes(me.id)) return;
        const cId = `group:${data.to}`;
        const msgs = db.messages.get(cId) || [];
        msgs.push(msg);
        db.messages.set(cId, msgs);
        // Deliver to all group members
        group.members.forEach(memberId => {
          io.to(`user:${memberId}`).emit('message:new', msg);
        });
      } else {
        const cId = chatId(me.id, data.to);
        const msgs = db.messages.get(cId) || [];
        msg.delivered = onlineUsers.size > 0;
        msgs.push(msg);
        db.messages.set(cId, msgs);
        io.to(`user:${data.to}`).emit('message:new', msg);
        socket.emit('message:new', msg); // echo to sender
      }

      if (ack) ack({ success: true, messageId: msg.id });
    } catch (e) {
      if (ack) ack({ success: false, error: e.message });
    }
  });

  // ── DELETE / EDIT MESSAGE ───────────────────────────────────
  socket.on('message:delete', ({ messageId, chatId: cId, forEveryone }) => {
    const msgs = db.messages.get(cId) || [];
    const msg = msgs.find(m => m.id === messageId);
    if (msg && msg.from === db.users.get(phone)?.id) {
      if (forEveryone) {
        msg.deleted = true;
        msg.content = 'This message was deleted';
        msg.mediaUrl = null;
      }
      io.to(`user:${msg.to}`).emit('message:deleted', { messageId, cId, forEveryone });
    }
  });

  socket.on('message:edit', ({ messageId, chatId: cId, newContent }) => {
    const msgs = db.messages.get(cId) || [];
    const msg = msgs.find(m => m.id === messageId);
    if (msg && msg.from === db.users.get(phone)?.id) {
      msg.content = sanitize(newContent);
      msg.edited = true;
      msg.editedAt = new Date().toISOString();
      io.to(`user:${msg.to}`).emit('message:edited', { messageId, cId, newContent: msg.content });
    }
  });

  // ── REACTIONS ───────────────────────────────────────────────
  socket.on('message:react', ({ messageId, chatId: cId, emoji }) => {
    const msgs = db.messages.get(cId) || [];
    const msg = msgs.find(m => m.id === messageId);
    if (msg) {
      const me = db.users.get(phone);
      if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
      const idx = msg.reactions[emoji].indexOf(me.id);
      if (idx >= 0) msg.reactions[emoji].splice(idx, 1);
      else msg.reactions[emoji].push(me.id);
      io.to(`user:${msg.from}`).emit('message:reacted', { messageId, reactions: msg.reactions });
      io.to(`user:${msg.to}`).emit('message:reacted', { messageId, reactions: msg.reactions });
    }
  });

  // ── READ RECEIPTS ───────────────────────────────────────────
  socket.on('message:read', ({ chatId: cId, fromUserId }) => {
    const msgs = db.messages.get(cId) || [];
    msgs.forEach(m => { if (m.from === fromUserId) m.read = true; });
    io.to(`user:${fromUserId}`).emit('message:read', { chatId: cId });
  });

  // ── TYPING ──────────────────────────────────────────────────
  socket.on('typing:start', ({ to, isGroup }) => {
    const me = db.users.get(phone);
    if (!me) return;
    const target = isGroup ? `group:${to}` : `user:${to}`;
    io.to(`user:${to}`).emit('typing:start', { from: me.id, name: me.name });
  });
  socket.on('typing:stop', ({ to }) => {
    const me = db.users.get(phone);
    if (!me) return;
    io.to(`user:${to}`).emit('typing:stop', { from: me.id });
  });

  // ── CALLS ───────────────────────────────────────────────────
  socket.on('call:initiate', ({ to, type }) => { // type: voice|video
    const me = db.users.get(phone);
    if (!me) return;
    const callRecord = { id: uuidv4(), from: me.id, to, type, startedAt: new Date().toISOString(), status: 'ringing' };
    db.calls.set(callRecord.id, callRecord);
    io.to(`user:${to}`).emit('call:incoming', { callId: callRecord.id, from: me.id, fromName: me.name, fromEmoji: me.emoji, type });
  });
  socket.on('call:accept', ({ callId }) => {
    const call = db.calls.get(callId);
    if (call) { call.status = 'connected'; io.to(`user:${call.from}`).emit('call:accepted', { callId }); }
  });
  socket.on('call:reject', ({ callId }) => {
    const call = db.calls.get(callId);
    if (call) { call.status = 'rejected'; io.to(`user:${call.from}`).emit('call:rejected', { callId }); }
  });
  socket.on('call:end', ({ callId }) => {
    const call = db.calls.get(callId);
    if (call) { call.status = 'ended'; call.endedAt = new Date().toISOString(); io.to(`user:${call.from}`).emit('call:ended', { callId }); io.to(`user:${call.to}`).emit('call:ended', { callId }); }
  });
  // WebRTC signaling
  socket.on('call:signal', ({ to, signal, callId }) => {
    io.to(`user:${to}`).emit('call:signal', { from: db.users.get(phone)?.id, signal, callId });
  });

  // ── LIVE LOCATION ───────────────────────────────────────────
  socket.on('location:update', ({ lat, lng, district }) => {
    const me = db.users.get(phone);
    if (!me || !me.locationOn) return;
    me.location = { lat, lng, district, updatedAt: new Date().toISOString() };
    // Broadcast to anyone who has an open chat with this user
    io.emit('location:update', { userId: me.id, lat, lng, district });
  });

  // ── DISCONNECT ──────────────────────────────────────────────
  socket.on('disconnect', () => {
    onlineUsers.delete(socket.id);
    if (user) {
      user.online = false;
      user.lastSeen = new Date().toISOString();
    }
    io.emit('user:online', { userId, online: false, lastSeen: user?.lastSeen });
    console.log(`🔴 ${phone} disconnected`);
  });
});

// ─── START ────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`\n🚀 J&G Server running on port ${PORT}`);
  console.log(`🇺🇬 Uganda's Own Messenger`);
  console.log(`📡 Socket.io ready`);
  console.log(`📱 SMS OTP: ${SMS ? 'Africa\'s Talking ACTIVE' : 'Console mode (add AT_API_KEY to .env)'}`);
  console.log(`🌐 http://localhost:${PORT}\n`);
});

module.exports = { app, server, io };
