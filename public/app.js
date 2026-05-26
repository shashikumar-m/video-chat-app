// CONFIG - Replace with your Google credentials
const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com';
const GOOGLE_API_KEY = 'YOUR_GOOGLE_API_KEY';
const GOOGLE_SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly';

const socket = io();
let peer, localStream, currentRoom, userName;
let peers = {};
let isMuted = false, isVideoOff = false;
let accessToken = null;

const loginScreen = document.getElementById('login');
const appScreen = document.getElementById('app');
const joinBtn = document.getElementById('joinBtn');
const nameInput = document.getElementById('nameInput');
const roomInput = document.getElementById('roomInput');

joinBtn.onclick = async () => {
  userName = nameInput.value.trim() || 'Anonymous';
  currentRoom = roomInput.value.trim() || 'general';
  if (!userName || !currentRoom) return;
  
  loginScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  document.getElementById('roomTitle').textContent = `# ${currentRoom}`;
  
  await initMedia();
  initPeer();
};

async function initMedia() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    addVideoStream('You', localStream, true);
  } catch (err) {
    alert('Camera/mic permission needed');
    console.error(err);
  }
}

function initPeer() {
  peer = new Peer(undefined, {
    host: location.hostname,
    port: location.port || (location.protocol === 'https:' ? 443 : 80),
    path: '/peerjs/myapp',
    secure: location.protocol === 'https:'
  });

  peer.on('open', peerId => {
    socket.emit('join-room', { roomId: currentRoom, userName, peerId });
  });

  peer.on('call', call => {
    call.answer(localStream);
    call.on('stream', remoteStream => {
      addVideoStream(call.metadata?.userName || 'Friend', remoteStream);
    });
    call.on('close', () => removeVideo(call.peer));
    peers[call.peer] = call;
  });

  socket.on('room-users', users => {
    updateParticipants(users.length + 1);
    users.forEach(user => connectToUser(user.peerId, user.userName));
  });

  socket.on('user-joined', ({ userName: newName, peerId }) => {
    addSystemMessage(`${newName} joined`);
    connectToUser(peerId, newName);
    updateParticipants(Object.keys(peers).length + 2);
  });

  socket.on('user-left', ({ userName: leftName, peerId }) => {
    addSystemMessage(`${leftName} left`);
    if (peers[peerId]) peers[peerId].close();
    removeVideo(peerId);
    updateParticipants(Object.keys(peers).length + 1);
  });
}

function connectToUser(peerId, theirName) {
  if (peers[peerId]) return;
  const call = peer.call(peerId, localStream, { metadata: { userName } });
  call.on('stream', remoteStream => {
    addVideoStream(theirName, remoteStream, false, peerId);
  });
  call.on('close', () => removeVideo(peerId));
  peers[peerId] = call;
}

function addVideoStream(name, stream, isLocal = false, peerId = null) {
  const grid = document.getElementById('videoGrid');
  const existing = document.getElementById(`video-${peerId || 'local'}`);
  if (existing) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'video-wrapper';
  wrapper.id = `video-${peerId || 'local'}`;
  
  const video = document.createElement('video');
  video.srcObject = stream;
  video.autoplay = true;
  video.playsInline = true;
  if (isLocal) video.muted = true;
  video.onloadedmetadata = () => video.play();
  
  const label = document.createElement('div');
  label.className = 'video-label';
  label.textContent = name;
  
  wrapper.appendChild(video);
  wrapper.appendChild(label);
  grid.appendChild(wrapper);
}

function removeVideo(peerId) {
  const el = document.getElementById(`video-${peerId}`);
  if (el) el.remove();
  delete peers[peerId];
}

// --- CHAT ---
const messagesEl = document.getElementById('messages');
const msgInput = document.getElementById('msgInput');
const sendBtn = document.getElementById('sendBtn');

sendBtn.onclick = sendMessage;
msgInput.onkeypress = e => { if (e.key === 'Enter') sendMessage(); };
msgInput.oninput = () => socket.emit('typing', { roomId: currentRoom, userName });

function sendMessage() {
  const text = msgInput.value.trim();
  if (!text) return;
  socket.emit('chat-message', { roomId: currentRoom, sender: userName, text, type: 'text' });
  msgInput.value = '';
}

socket.on('chat-message', msg => {
  const div = document.createElement('div');
  div.className = 'message' + (msg.sender === userName ? ' me' : '');
  
  let content = `<div class="message-sender">${msg.sender}</div><div class="message-bubble"><div class="message-text">${escapeHtml(msg.text || '')}</div>`;
  
  if (msg.type === 'drive' && msg.fileUrl) {
    content += `<div class="drive-file" onclick="window.open('${msg.fileUrl}', '_blank')">📄 ${escapeHtml(msg.driveFileName || 'Drive File')} <span style="margin-left:auto;opacity:.7">Open in Drive</span></div>`;
  }
  content += `</div><div class="message-time">${new Date(msg.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>`;
  
  div.innerHTML = content;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
});

socket.on('chat-history', history => {
  messagesEl.innerHTML = '';
  history.forEach(m => socket.emit('chat-message', m)); // reuse handler? better loop
  // Actually render directly
  messagesEl.innerHTML = '';
  history.forEach(msg => {
    const div = document.createElement('div');
    div.className = 'message' + (msg.sender === userName ? ' me' : '');
    let content = `<div class="message-sender">${msg.sender}</div><div class="message-bubble"><div class="message-text">${escapeHtml(msg.text || '')}</div>`;
    if (msg.type === 'drive') {
      content += `<div class="drive-file" onclick="window.open('${msg.fileUrl}', '_blank')">📄 ${escapeHtml(msg.driveFileName || 'Drive File')}</div>`;
    }
    content += `</div><div class="message-time">${new Date(msg.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>`;
    div.innerHTML = content;
    messagesEl.appendChild(div);
  });
  messagesEl.scrollTop = messagesEl.scrollHeight;
});

socket.on('typing', ({ userName: typer }) => {
  const typingEl = document.getElementById('typing');
  typingEl.textContent = `${typer} is typing...`;
  setTimeout(() => typingEl.textContent = '', 2000);
});

function addSystemMessage(text) {
  const div = document.createElement('div');
  div.style.textAlign = 'center';
  div.style.color = '#8696a0';
  div.style.fontSize = '12px';
  div.style.margin = '10px 0';
  div.textContent = text;
  messagesEl.appendChild(div);
}

function escapeHtml(s) { return s.replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }

// --- NOTES ---
const noteArea = document.getElementById('sharedNote');
const noteStatus = document.getElementById('noteStatus');
let noteTimeout;

socket.on('note-update', ({ content }) => {
  if (document.activeElement !== noteArea) {
    noteArea.value = content;
  }
});

noteArea.addEventListener('input', () => {
  socket.emit('note-update', { roomId: currentRoom, content: noteArea.value });
  noteStatus.textContent = 'Saving...';
  clearTimeout(noteTimeout);
  noteTimeout = setTimeout(() => {
    fetch(`/api/note/${currentRoom}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: noteArea.value })
    }).then(() => noteStatus.textContent = 'Saved to MongoDB');
  }, 800);
});

// Load note on join
socket.on('room-users', async () => {
  const res = await fetch(`/api/note/${currentRoom}`);
  const note = await res.json();
  noteArea.value = note.content || '';
});

// --- CONTROLS ---
document.getElementById('muteBtn').onclick = function() {
  isMuted = !isMuted;
  localStream.getAudioTracks()[0].enabled = !isMuted;
  this.classList.toggle('active', isMuted);
  this.textContent = isMuted ? '🔇' : '🎤';
};

document.getElementById('videoBtn').onclick = function() {
  isVideoOff = !isVideoOff;
  localStream.getVideoTracks()[0].enabled = !isVideoOff;
  this.classList.toggle('active', isVideoOff);
  this.textContent = isVideoOff ? '📵' : '📹';
};

document.getElementById('screenBtn').onclick = async function() {
  try {
    const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const videoTrack = screenStream.getVideoTracks()[0];
    Object.values(peers).forEach(call => {
      const sender = call.peerConnection.getSenders().find(s => s.track.kind === 'video');
      if (sender) sender.replaceTrack(videoTrack);
    });
    // Replace local preview
    const localVideo = document.querySelector('#video-local video');
    if (localVideo) localVideo.srcObject = screenStream;
    videoTrack.onended = () => {
      const camTrack = localStream.getVideoTracks()[0];
      Object.values(peers).forEach(call => {
        const sender = call.peerConnection.getSenders().find(s => s.track.kind === 'video');
        if (sender) sender.replaceTrack(camTrack);
      });
      if (localVideo) localVideo.srcObject = localStream;
    };
  } catch(e) { console.error(e); }
};

document.getElementById('leaveBtn').onclick = () => location.reload();

// --- TABS ---
document.querySelectorAll('.tab').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab + 'Tab').classList.add('active');
  };
});

function updateParticipants(count) {
  document.getElementById('userCount').textContent = `${count} online`;
  const container = document.getElementById('participants');
  container.innerHTML = `<div class="participant">${userName} (you)</div>` + 
    Object.values(peers).map((_, i) => `<div class="participant">Friend ${i+1}</div>`).join('');
}

// --- GOOGLE DRIVE ---
let tokenClient, pickerInited = false, gisInited = false;

document.getElementById('authDriveBtn').onclick = initGoogleDrive;
document.getElementById('driveBtn').onclick = () => {
  if (!accessToken) {
    alert('Connect Google Drive first in Drive tab');
    document.querySelector('[data-tab="drive"]').click();
    return;
  }
  createPicker();
};

window.onload = () => {
  gapi.load('picker', () => { pickerInited = true; });
};

function initGoogleDrive() {
  if (GOOGLE_CLIENT_ID.includes('YOUR_')) {
    alert('Please add your Google Client ID and API Key in app.js first!');
    return;
  }
  
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: GOOGLE_SCOPES,
    callback: (tokenResponse) => {
      accessToken = tokenResponse.access_token;
      document.getElementById('driveStatus').textContent = '✅ Connected! You can now share Drive files.';
      document.getElementById('authDriveBtn').textContent = 'Connected';
    },
  });
  tokenClient.requestAccessToken();
  gisInited = true;
}

function createPicker() {
  const view = new google.picker.View(google.picker.ViewId.DOCS);
  view.setMimeTypes('image/png,image/jpeg,application/pdf,video/mp4,application/vnd.google-apps.document,application/vnd.google-apps.spreadsheet');
  
  const picker = new google.picker.PickerBuilder()
    .enableFeature(google.picker.Feature.NAV_HIDDEN)
    .setDeveloperKey(GOOGLE_API_KEY)
    .setOAuthToken(accessToken)
    .addView(view)
    .addView(new google.picker.DocsUploadView())
    .setCallback(pickerCallback)
    .build();
  picker.setVisible(true);
}

async function pickerCallback(data) {
  if (data.action === google.picker.Action.PICKED) {
    const file = data.docs[0];
    // Make file shareable (anyone with link can view)
    await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}/permissions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ role: 'reader', type: 'anyone' })
    });

    const fileUrl = file.url || `https://drive.google.com/file/d/${file.id}/view`;
    
    // Send to chat - stored in MongoDB
    socket.emit('chat-message', {
      roomId: currentRoom,
      sender: userName,
      text: `Shared a file: ${file.name}`,
      type: 'drive',
      fileUrl,
      driveFileId: file.id,
      driveFileName: file.name
    });
  }
}