import { io } from 'socket.io-client';
import api, { getToken } from '../api';
import { DEMO, API_URL } from '../config';
import userModel from './userModel';
import demo from './demoChats';
import { contacts } from './demoContacts';

const base = '/chat';
const idOf = value => String(value?._id ?? value);

async function search(userId, query) {
  const term = query.replace(/^@/, '').trim();
  if (!term) return [];
  const people = DEMO
    ? Object.values(contacts).filter(person =>
        [person.name, person.userName].some(field => field.toLowerCase().includes(term.toLowerCase())))
    : await userModel.getUsersComplit(term);
  return (people.users || people).filter(person => person._id && idOf(person) !== String(userId));
}

function message(raw, userId) {
  return {
    id: raw._id || raw.id,
    text: raw.text,
    createdAt: raw.createdAt,
    mine: typeof raw.mine === 'boolean' ? raw.mine : idOf(raw.senderId ?? raw.sender) === String(userId),
  };
}

function consent(data) {
  if (data.isRevealed === true) return 'accepted';
  if (data.declined === true) return 'declined';
  if (data.shouldPrompt === true) return 'incoming';
  if (data.pending === true || data.requestSent === true) return 'waiting';
  return null;
}

function normalize(chat, userId, hidden = false) {
  const messages = (chat.messages || []).map(row => message(row, userId));
  // Also mask legacy responses that still contain unapproved profile fields.
  const accepted = chat.isRevealed === true;
  const masked = !accepted && (hidden || chat.isAnonymous !== false);
  const peer = masked ? null : chat.users?.find(user => idOf(user) !== String(userId));
  const partner = peer && typeof peer === 'object' ? {
    name: peer.name, userName: peer.userName, profileImage: peer.profileImage,
  } : null;
  return {
    id: chat._id,
    state: masked ? consent(chat) || 'anonymous' : accepted ? 'accepted' : 'direct',
    partner,
    messages,
    noticeAt: messages.length,
    unread: Number(chat.unreadCount) || 0,
    updatedAt: chat.updatedAt || messages[messages.length - 1]?.createdAt,
  };
}

async function list(userId, room) {
  const params = room ? { room } : { summary: 1 };
  const { data } = await api.get(base + '/' + encodeURIComponent(userId), { params });
  return data.chats || data;
}

async function inbox(userId) {
  if (DEMO) return demo.inbox(userId);
  const chats = await list(userId);
  return chats.map(chat => normalize(chat, userId)).sort((a, b) =>
    new Date(b.updatedAt) - new Date(a.updatedAt));
}

async function checkConsent(userId, chatId) {
  if (DEMO) return null;
  const path = base + '/anonymous/checkReveal/' + encodeURIComponent(chatId) + '/' + encodeURIComponent(userId);
  const { data } = await api.get(path);
  return consent(data);
}

async function open(userId, { chatId, targetUser, hidden = false }) {
  if (DEMO) return demo.open(userId, { chatId, targetUser });
  const chat = chatId
    ? (await list(userId, chatId)).find(room => room._id === chatId)
    : (await api.post(base, { user2: targetUser._id })).data;
  if (!chat?._id) throw new Error('Room unavailable');
  const thread = normalize(chat, userId, hidden);
  if (thread.state === 'anonymous' && chat.shouldPrompt === undefined) {
    const state = await checkConsent(userId, thread.id);
    if (state === 'accepted') {
      const fresh = (await list(userId, thread.id)).find(item => item._id === thread.id);
      if (fresh?.isRevealed === true) return normalize(fresh, userId);
    } else if (state) thread.state = state;
  }
  return thread;
}

async function match(userId, chatId) {
  if (DEMO) return demo.match(userId);
  try {
    const { data } = chatId
      ? await api.post(base + '/anonymous/new', { chatId })
      : await api.post(base + '/anonymous', {});
    return data?._id || null;
  } catch (error) {
    if (error.response?.data?.error === 'No users available') return null;
    throw error;
  }
}

async function reveal(userId, thread, action) {
  const chatId = thread.id;
  if (DEMO) return demo.reveal(userId, chatId, action);
  if (action === 'request' ? thread.state !== 'anonymous'
    : thread.state !== 'incoming' || !['accept', 'decline'].includes(action)) {
    throw new Error('No pending consent');
  }
  const { data } = action === 'request'
    ? await api.post(base + '/anonymous/requestReveal', { chatId })
    : await api.post(base + '/anonymous/respondReveal', { chatId, accept: action === 'accept' });
  // Only the server can announce consent. Never unmask a cached payload.
  if (data.isRevealed === true || action === 'accept') {
    const updated = await open(userId, { chatId, hidden: true });
    if (updated.state !== 'anonymous') return updated;
  }
  return { ...thread, state: action === 'decline' ? 'declined' : 'waiting' };
}

async function send(userId, chatId, text, socket) {
  if (DEMO) return demo.send(userId, chatId, text);
  if (!socket?.connected || !currentSession(socket)) throw new Error('Not connected');
  const result = await socket.timeout(10000).emitWithAck('sendMessage', { roomId: chatId, text });
  if (!result?.ok) throw new Error('Message not saved');
}

function currentSession(socket) {
  if (socket.auth?.token && socket.auth.token === getToken()) return true;
  disconnect(socket);
  return false;
}

// Never join rooms from another session. The server verifies the credential
// again before accepting each action or delivering a private event.
function connect(roomId, refresh) {
  const token = getToken();
  if (!token) throw new Error('Sign in required');
  const socket = io(API_URL, { forceNew: true, auth: { token } });
  let joined = false;
  socket.on('connect', () => {
    if (!currentSession(socket)) return;
    if (roomId) socket.emit('joinRoom', roomId);
    if (joined) refresh();
    joined = true;
  });
  socket.on('connect_error', () => { if (!socket.active && currentSession(socket)) refresh(); });
  socket.on('disconnect', reason => {
    if (reason === 'io server disconnect' && currentSession(socket)) refresh();
  });
  return socket;
}

function watchInbox(_roomIds, refresh) {
  if (DEMO) return null;
  const socket = connect(null, refresh);
  // The authenticated account channel also covers newly created conversations.
  socket.on('inboxChanged', () => { if (currentSession(socket)) refresh(); });
  return socket;
}

function subscribe(userId, roomId, onMessage, onRefresh) {
  if (DEMO) return null;
  const socket = connect(roomId, onRefresh);
  socket.on('newMessage', raw => {
    if (currentSession(socket) && raw?.roomId === roomId && raw.text) onMessage(message(raw, userId));
  });
  const changed = event => { if (currentSession(socket) && event?.chatId === roomId) onRefresh(); };
  socket.on('chatRevealed', changed);
  socket.on('consentChanged', changed);
  return socket;
}

function disconnect(socket) {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
}

export default { inbox, open, search, match, send, reveal, subscribe, watchInbox, checkConsent, disconnect };
