import AsyncStorage from '@react-native-async-storage/async-storage';
import { contacts } from './demoContacts';

const incoming = [
  ['מה הדבר הראשון שעושים בחופש?', '9:35'],
  ['ים. עוד לפני הקפה של הבוקר', '9:36', true],
  ['רגע, איך אפשר לפני הקפה?', '9:38'],
  ['את הקפה לוקחים לים', '9:40', true],
];
const noa = [
  ['איך הייתה הגלישה אתמול?', '9:19', true],
  ['הים היה מושלם! נשארתי עד השקיעה', '9:22'],
  ['ראיתי את התמונה. איזה אור!', '9:23', true],
  ['חשבתי ללכת גם מחר', '9:31'],
  ['מחר בשש מול הים?', '9:32'],
];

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
      { ...direct(contacts.noa, noa, 2), draft: 'סגור, אני מביאה קפה' },
      direct(contacts.yonatan, [['יצא מעולה, תודה על התמונות!', '8:50']]),
      direct(contacts.maya, [['שלחתי לך את הפלייליסט', 'אתמול']]),
      direct(contacts.itay, [['בדיוק חשבתי על זה גם', 'אתמול']]),
    ],
  };
}

// Serialize writes so a read receipt cannot replace a message sent at the same time.
let pending = Promise.resolve();
function store(userId, change) {
  const key = 'momenta:demo:chats:v1:' + userId;
  const result = pending.then(async () => {
    const value = await AsyncStorage.getItem(key);
    const data = value ? JSON.parse(value) : seed();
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
    const replies = {
      request: ['waiting', 'אז מה הקפה הקבוע שלך?'],
      decline: ['declined', 'איזה קפה לקחת לים?'],
      accept: ['accepted', 'אז קפה ראשון עליי?'],
    };
    const [state, text] = replies[action];
    thread.state = state;
    if (state === 'accepted') {
      thread.partner = { _id: 'uri', name: 'אורי לוין', userName: 'uri.levin', profileImage: 31 };
    }
    thread.noticeAt = thread.messages.length;
    thread.messages.push({ id: String(thread.noticeAt), text, time: '9:42', mine: false });
  });
}

export default { inbox: userId => store(userId), open, match, send, reveal };
