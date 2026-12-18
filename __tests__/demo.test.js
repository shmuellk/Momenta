import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { io } from 'socket.io-client';
import { DEMO } from '../config';
import auth from '../models/authModel';
import users from '../models/userModel';
import { demoLogin, demoCode } from '../models/demoAccounts';
import { addComment, createPost, getFeed, getProfilePosts, toggleLike } from '../models/postModel';
import chat from '../models/chatModel';

jest.mock('../api', () => require('axios'));
jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn() }));
jest.mock('socket.io-client', () => ({ io: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-crypto', () => ({
  randomUUID: () => require('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: (name, value) => require('node:crypto').createHash(name).update(value).digest('hex'),
}));

beforeEach(async () => {
  expect(DEMO).toBe(true);
  await AsyncStorage.clear();
});

afterEach(() => {
  for (const fn of [axios.get, axios.post, axios.put, io]) expect(fn).not.toHaveBeenCalled();
});

test('offline demo has no live second factor or authenticator enrollment', async () => {
  await expect(users.completeLogin('demo', '123456')).rejects.toThrow();
  await expect(auth.setup('demo')).rejects.toThrow();
  await expect(auth.confirm('123456')).rejects.toThrow();
  await expect(auth.disable('demo', '123456')).rejects.toThrow();
});

test('activation, validation, updating and signing back in keep secrets out of storage', async () => {
  const draft = {
    name: 'ים כהן', email: 'yam@example.com', userName: 'yam', phone: '0500000011',
    gender: 'נקבה', password: 'DemoAccount1!', profileImage: 30,
  };
  expect((await auth.register(draft)).ok).toBe(true);
  expect((await auth.verify(draft, '0000')).ok).toBe(false);
  expect(await users.login(draft)).toBe(false);
  const { data: { user } } = await auth.verify(draft, demoCode);
  expect(user.name).toBe(draft.name);
  expect(user).not.toHaveProperty('password');
  expect((await auth.register(draft)).duplicate).toBe(true);
  await users.updateUser({ userId: user._id, name: 'ים לוי', password: 'AnotherPass1!' });
  expect(await users.login(draft)).toBe(false);
  expect((await users.login({ ...draft, password: 'AnotherPass1!' })).user.name).toBe('ים לוי');
  const values = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
  expect(values).not.toMatch(/DemoAccount1!|AnotherPass1!/);
});

test('likes and comments persist without overwriting concurrent changes', async () => {
  const { user } = await users.login(demoLogin);
  const [post] = (await getFeed(user)).posts;
  expect(post.liked).toBe(true);
  await Promise.all([toggleLike(user, post), addComment(user, post._id, '  איזה רגע! ')]);
  const [next] = (await getFeed(user)).posts;
  expect(next.likes).toBe(post.likes - 1);
  expect(next.liked).toBe(false);
  expect(next.comments).toHaveLength(post.comments.length + 1);
  expect(next.comments[0].text).toBe('איזה רגע!');
  await expect(addComment(user, post._id, '  ')).rejects.toThrow();
});

test('publishing updates the feed and the right profile only', async () => {
  const { user } = await users.login(demoLogin);
  const other = { _id: 'different' };
  const post = await createPost(user, 40, 'בוקר חדש');
  expect((await getFeed(user)).posts[0]).toEqual(post);
  const gallery = await getProfilePosts(user);
  expect(gallery[0]).toEqual(post);
  expect(gallery.filter(item => item.image === 40)).toHaveLength(1);
  expect(await getProfilePosts(other)).toEqual([]);
  expect((await getFeed(other)).posts.map(p => p._id)).not.toContain(post._id);
});

test('a direct message survives reopening and clears the unread counter', async () => {
  const [noa] = await chat.search('dana', 'Noa');
  expect(noa).toMatchObject({ name: 'Noa Levi', userName: 'noa.levy' });
  const thread = await chat.open('dana', { targetUser: noa });
  await chat.send('dana', thread.id, 'נדבר מחר');
  const reopened = await chat.open('dana', { chatId: thread.id });
  expect(reopened.messages.at(-1)).toMatchObject({ mine: true, text: 'נדבר מחר' });
  expect(reopened.unread).toBe(0);
  expect(chat.subscribe('dana', thread.id)).toBeNull();
});

test('an older offline demo keeps user edits and only refreshes built-in copy', async () => {
  const { user } = await users.login(demoLogin);
  const text = 'טקסט שלי';
  await users.updateUser({ userId: user._id, name: text });
  const [wave] = (await getFeed(user)).posts;
  await toggleLike(user, wave);
  await addComment(user, wave._id, text);
  const own = await createPost(user, 40, text);
  const key = 'momenta:demo:posts:v1:dana';
  const saved = JSON.parse(await AsyncStorage.getItem(key));
  const sample = saved.find(post => post._id === 'wave');
  sample.text = 'כיתוב הדגמה';
  sample.comments[0].text = 'תגובת הדגמה';
  await AsyncStorage.setItem(key, JSON.stringify(saved));

  const restored = await users.getUser('dana');
  expect(restored.name).toBe(text);
  const { posts } = await getFeed(restored);
  expect(posts[0]).toMatchObject({ _id: own._id, text });
  const post = posts.find(item => item._id === 'wave');
  expect(post).toMatchObject({ liked: false, likes: wave.likes - 1, text: wave.text });
  expect(post.comments.some(item => item.text === text)).toBe(true);
  expect(post.comments.find(item => item._id === 'wave-0').text).toBe('The last wave is always the best.');
});

test('a legacy demo account and contact keep their identifiers when names are translated', async () => {
  await users.updateUser({ userId: 'dana', name: 'דנה רז', userName: 'dana.custom' });
  const { user } = await users.login(demoLogin);
  expect(user).toMatchObject({ _id: 'dana', name: 'Dana Raz', userName: 'dana.custom' });
  const [yael] = await chat.search('dana', 'yael');
  const room = await chat.open('dana', { targetUser: { ...yael, name: 'יעל רום' } });
  const reopened = await chat.open('dana', { chatId: room.id });
  expect(reopened.partner).toMatchObject({ _id: 'yael', name: 'Yael Rom' });
});

test('older demo chats keep real messages and privacy when refreshing sample conversations', async () => {
  const key = 'momenta:demo:chats:v1:dana';
  const text = 'נדבר מחר';
  await chat.send('dana', 'direct-noa', text);
  const stored = JSON.parse(await AsyncStorage.getItem(key));
  const direct = stored.threads.find(thread => thread.id === 'direct-noa');
  direct.partner.name = 'נועה לוי';
  direct.messages[0].text = 'איך הייתה הגלישה אתמול?';
  stored.threads.find(thread => thread.id === 'hidden').messages[0].text = 'שאלה';
  await AsyncStorage.setItem(key, JSON.stringify(stored));

  const room = await chat.open('dana', { chatId: direct.id });
  expect(room.partner.name).toBe('Noa Levi');
  expect(room.messages[0].text).toBe('How was the surf yesterday?');
  expect(room.messages.at(-1)).toMatchObject({ text, mine: true });
  const hidden = await chat.open('dana', { chatId: 'hidden' });
  expect(hidden.messages[0].text).toBe('First thing you do on vacation?');
  expect(hidden.partner).toBeFalsy();
});

test('consent is required and declining keeps the room anonymous after reopening', async () => {
  const [incoming] = await chat.inbox('dana');
  expect(incoming.partner).toBeFalsy();
  await chat.reveal('dana', incoming, 'decline');
  const declined = await chat.open('dana', { chatId: incoming.id });
  expect(declined.state).toBe('declined');
  expect(declined.partner).toBeFalsy();
  await expect(chat.reveal('dana', declined, 'accept')).rejects.toThrow();
  const fresh = await chat.open('dana', { chatId: await chat.match('dana') });
  const pending = await chat.reveal('dana', fresh, 'request');
  expect(pending.state).toBe('waiting');
  expect(pending.partner).toBeFalsy();
  expect(await chat.match('dana')).toBeNull();
  const next = await chat.open('dana', { chatId: await chat.match('dana') });
  const accepted = await chat.reveal('dana', next, 'accept');
  expect(accepted.state).toBe('accepted');
  expect(accepted.partner.name).toBeTruthy();
  expect((await chat.inbox('dana')).find(t => t.id === incoming.id).partner).toBeFalsy();
});
