# LiveTalk - WhatsApp-like Video Chat with Google Drive

Full-stack app with:
- ✅ Live video calls (WebRTC + PeerJS)
- ✅ Real-time chat (Socket.io)
- ✅ Shared notes (collaborative, saved in MongoDB)
- ✅ Google Drive file sharing (files stay in your Drive)
- ✅ MongoDB for persistence

## Tech Stack
- Backend: Node.js, Express, Socket.io, PeerJS Server, Mongoose
- Frontend: Vanilla JS, WebRTC
- Database: MongoDB
- Storage: Google Drive API

## Setup

1. **Install dependencies**
```bash
cd video-chat-app
npm install
```

2. **Start MongoDB**
- Local: `mongod`
- Or use MongoDB Atlas (free) and update `.env`

3. **Configure environment**
```bash
cp .env.example .env
# Edit MONGO_URI if needed
```

4. **Add Google Drive credentials** (required for file sharing)
Edit `public/app.js`:
```js
const GOOGLE_CLIENT_ID = 'YOUR_CLIENT_ID.apps.googleusercontent.com';
const GOOGLE_API_KEY = 'YOUR_API_KEY';
```

Get them from:
1. https://console.cloud.google.com
2. Create project → Enable "Google Drive API" and "Google Picker API"
3. APIs & Services → Credentials
   - Create API Key
   - Create OAuth 2.0 Client ID (Web application)
   - Add Authorized JavaScript origins: `http://localhost:3000`

5. **Run**
```bash
npm start
```
Open http://localhost:3000

## How it works

**Video Calls:** Peer-to-peer WebRTC. Signaling via Socket.io + PeerJS. No server bandwidth used for video.

**Chat:** Messages saved in MongoDB (`messages` collection). History loads when you join.

**Notes:** Shared textarea, syncs in real-time via Socket.io, autosaves to MongoDB (`notes` collection).

**Google Drive:**
- Click "Connect Google Drive" in Drive tab
- Click 📎 in chat → Pick file from Drive or upload new
- App makes file "anyone with link can view"
- Link is sent in chat → MongoDB stores the reference
- Other person clicks → opens directly in Google Drive

Files are NEVER uploaded to our server. They stay in YOUR Google Drive.

## Deploy

- Frontend + backend in one Node app
- Works on Railway, Render, Heroku, VPS
- Requires: Node 18+, MongoDB Atlas
- Set environment variables

## Project Structure
```
server.js          - Express + Socket.io + PeerJS + Mongo
public/
  index.html       - WhatsApp-like UI
  app.js           - WebRTC, chat, Drive picker
  style.css        - Dark theme
```

## Features to add
- User authentication
- End-to-end encryption
- File uploads to Drive from app
- Group admin controls
- Mobile responsive improvements
Pull Shark 1
pull shark 2
Pull Shark 3
