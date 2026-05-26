require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const { ExpressPeerServer } = require('peer');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- MongoDB ---
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/videochat';
mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

const messageSchema = new mongoose.Schema({
  roomId: String,
  sender: String,
  text: String,
  type: { type: String, enum: ['text', 'drive', 'file'], default: 'text' },
  fileUrl: String,
  driveFileId: String,
  driveFileName: String,
  timestamp: { type: Date, default: Date.now }
});

const noteSchema = new mongoose.Schema({
  roomId: { type: String, unique: true },
  content: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now }
});

const Message = mongoose.model('Message', messageSchema);
const Note = mongoose.model('Note', noteSchema);

// --- PeerJS Server ---
const peerServer = ExpressPeerServer(server, {
  path: '/myapp',
  debug: true
});
app.use('/peerjs', peerServer);

// --- API Routes ---
app.get('/api/messages/:roomId', async (req, res) => {
  const messages = await Message.find({ roomId: req.params.roomId }).sort({ timestamp: 1 }).limit(200);
  res.json(messages);
});

app.get('/api/note/:roomId', async (req, res) => {
  let note = await Note.findOne({ roomId: req.params.roomId });
  if (!note) note = await Note.create({ roomId: req.params.roomId, content: '' });
  res.json(note);
});

app.post('/api/note/:roomId', async (req, res) => {
  const { content } = req.body;
  const note = await Note.findOneAndUpdate(
    { roomId: req.params.roomId },
    { content, updatedAt: new Date() },
    { upsert: true, new: true }
  );
  res.json(note);
});

// --- Socket.io ---
const rooms = {};

io.on('connection', socket => {
  console.log('User connected:', socket.id);

  socket.on('join-room', async ({ roomId, userName, peerId }) => {
    socket.join(roomId);
    socket.data = { roomId, userName, peerId };
    
    if (!rooms[roomId]) rooms[roomId] = [];
    rooms[roomId].push({ socketId: socket.id, userName, peerId });

    // Notify others
    socket.to(roomId).emit('user-joined', { userName, peerId, socketId: socket.id });
    
    // Send existing users to new user
    const otherUsers = rooms[roomId].filter(u => u.socketId !== socket.id);
    socket.emit('room-users', otherUsers);

    // Send chat history
    const history = await Message.find({ roomId }).sort({ timestamp: -1 }).limit(50);
    socket.emit('chat-history', history.reverse());
  });

  socket.on('chat-message', async (data) => {
    const { roomId, sender, text, type, fileUrl, driveFileId, driveFileName } = data;
    const msg = await Message.create({ roomId, sender, text, type, fileUrl, driveFileId, driveFileName });
    io.to(roomId).emit('chat-message', msg);
  });

  socket.on('note-update', async ({ roomId, content }) => {
    socket.to(roomId).emit('note-update', { content });
    // Debounced save
    await Note.findOneAndUpdate({ roomId }, { content, updatedAt: new Date() }, { upsert: true });
  });

  socket.on('typing', ({ roomId, userName }) => {
    socket.to(roomId).emit('typing', { userName });
  });

  socket.on('disconnect', () => {
    const { roomId, userName, peerId } = socket.data || {};
    if (roomId && rooms[roomId]) {
      rooms[roomId] = rooms[roomId].filter(u => u.socketId !== socket.id);
      socket.to(roomId).emit('user-left', { userName, peerId });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});