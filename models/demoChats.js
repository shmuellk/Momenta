import AsyncStorage from '@react-native-async-storage/async-storage';
import { contacts } from './demoContacts';

const incoming = [
  ['First thing you do on vacation?', '9:35'],
  ['Beach. Even before coffee.', '9:36', true],
  ['Wait, before coffee?', '9:38'],
  ['I take my coffee to the beach!', '9:40', true],
];
const noa = [
  ['How was the surf yesterday?', '9:19', true],
  ['Perfect! I stayed until sunset.', '9:22'],
  ['I saw your photo. That light!', '9:23', true],
  ['Thinking of going back tomorrow.', '9:31'],
  ['Meet me at the beach at six?', '9:32'],
];
const replies = {
  request: ['waiting', 'So what’s your usual order?'],
  decline: ['declined', 'What coffee did you take to the beach?'],
  accept: ['accepted', 'First coffee’s on me?'],
};
const matchPartner = { _id: 'uri', name: 'Uri Levin', userName: 'uri.levin', profileImage: 31 };

function messages(rows) {
  return rows.map(([text, time, mine = false], id) => ({ id: String(id), text, time, mine }));
}

function direct(partner, rows = [], unread = 0) {
  return { id: 'direct-' + partner._id, state: 'direct', partner, messages: messages(rows), unread };
}

function anonymous(id, state) {
  return {
    id, state, messages: messages(incoming), noticeAt: incoming.length,
    unread: state === 'incoming' ? 1 : 0,
  };
}

function seed() {
  return {
    matches: 0,
    threads: [
      anonymous('hidden', 'incoming'),
      { ...direct(contacts.noa, noa, 2), draft: 'Deal. I’ll bring coffee.' },
      direct(contacts.yonatan, [['Great shots, thanks!', '8:50']]),
      direct(contacts.maya, [['Sent you the playlist.', 'Yesterday']]),
      direct(contacts.itay, [['I was thinking the same thing.', 'Yesterday']]),
    ],
  };
}

// Earlier offline demos persisted the sample copy with the chat state. Only
// scripted messages carry a fixed display time. User messages have createdAt.
function restore(value) {
  const samples = seed();
  if (!value) return samples;
  const data = JSON.parse(value);
  for (const thread of data.threads) {
    const sample = samples.threads.find(item => item.id === (thread.state === 'direct' ? thread.id : 'hidden'));
    if (thread.state === 'direct') {
      const contact = contacts[thread.partner?._id];
      if (contact) thread.partner = contact;
      if (sample?.draft && thread.draft === 'סגור, אני מביאה קפה') thread.draft = sample.draft;
    } else if (thread.state === 'accepted' && thread.partner?._id === matchPartner._id) {
      thread.partner = matchPartner;
    }
    if (!sample) continue;
    for (const message of thread.messages) {
      if (message.createdAt || !message.time) continue;
      const scripted = sample.messages.find(item => item.id === message.id);
      if (scripted) {
        message.text = scripted.text;
        message.time = scripted.time;
      } else if (message.id === String(thread.noticeAt) && message.time === '9:42') {
        const reply = Object.values(replies).find(([state]) => state === thread.state);
        if (reply) message.text = reply[1];
      }
    }
  }
  return data;
}

// Serialize writes so a read receipt cannot replace a message sent at the same time.
let pending = Promise.resolve();
function store(userId, change) {
  const key = 'momenta:demo:chats:v1:' + userId;
  const result = pending.then(async () => {
    const value = await AsyncStorage.getItem(key);
    const data = restore(value);
    if (!change) return data.threads;
    const thread = change(data);
    await AsyncStorage.setItem(key, JSON.stringify(data));
    return thread;
  });
  pending = result.then(() => {}, () => {});
  return result;
}

function open(userId, { chatId, targetUser }) {
  return store(userId, ({ threads }) => {
    const id = chatId || 'direct-' + targetUser._id;
    let thread = threads.find(item => item.id === id);
    if (!thread && targetUser && !chatId) {
      thread = direct(targetUser);
      threads.unshift(thread);
    }
    if (!thread) throw new Error('Unknown room');
    thread.unread = 0;
    return thread;
  });
}

function match(userId) {
  return store(userId, data => {
    // A second search demonstrates the unavailable screen. Retrying succeeds.
    data.matches++;
    if (data.matches % 3 === 2) return null;
    const state = data.matches % 3 === 1 ? 'anonymous' : 'incoming';
    const thread = anonymous('match-' + data.matches, state);
    data.threads.unshift(thread);
    return thread.id;
  });
}

function update(userId, id, change) {
  return store(userId, ({ threads }) => {
    const index = threads.findIndex(item => item.id === id);
    if (index < 0) throw new Error('Unknown room');
    const [thread] = threads.splice(index, 1);
    change(thread);
    threads.unshift(thread);
    return thread;
  });
}

function send(userId, id, text) {
  return update(userId, id, thread => {
    thread.draft = '';
    thread.messages.push({
      id: String(thread.messages.length), text, mine: true, createdAt: new Date().toISOString(),
    });
  });
}

function reveal(userId, id, action) {
  return update(userId, id, thread => {
    const expected = action === 'request' ? 'anonymous' : 'incoming';
    if (thread.state !== expected) throw new Error('No pending consent');
    const [state, text] = replies[action];
    thread.state = state;
    if (state === 'accepted') {
      thread.partner = matchPartner;
    }
    thread.noticeAt = thread.messages.length;
    thread.messages.push({ id: String(thread.noticeAt), text, time: '9:42', mine: false });
  });
}

export default { inbox: userId => store(userId), open, match, send, reveal };
