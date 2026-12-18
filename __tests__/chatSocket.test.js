import { EventEmitter } from 'events';
import { io } from 'socket.io-client';
import { getToken } from '../api';
import chat, { mergeThread } from '../models/chatModel';

jest.mock('../config', () => ({ DEMO: false, API_URL: 'https://example.invalid' }));
jest.mock('../api', () => ({ __esModule: true, default: {}, getToken: jest.fn() }));
jest.mock('socket.io-client', () => ({ io: jest.fn() }));
jest.mock('../models/userModel', () => ({}));
jest.mock('../models/demoChats', () => ({}));

function mockConnection() {
  const socket = new EventEmitter();
  socket.auth = { token: 'session' };
  socket.disconnect = jest.fn(() => { socket.connected = false; });
  socket.timeout = jest.fn(() => socket);
  socket.emitWithAck = jest.fn().mockResolvedValue({ ok: true });
  socket.connected = true;
  const outbound = jest.spyOn(socket, 'emit');
  io.mockReturnValueOnce(socket);
  return { socket, outbound };
}

beforeEach(() => {
  io.mockReset();
  getToken.mockReturnValue('session');
});

test('the first join and every reconnect refresh history only after server membership', async () => {
  const { socket } = mockConnection();
  const receive = jest.fn();
  const refresh = jest.fn();
  expect(io).not.toHaveBeenCalled();
  const connection = chat.subscribe('me', 'r', receive, refresh);
  expect(io).toHaveBeenCalledWith('https://example.invalid', {
    forceNew: true, auth: { token: 'session' },
  });
  socket.emit('connect');
  expect(socket.timeout).toHaveBeenCalledWith(10000);
  expect(socket.emitWithAck).toHaveBeenCalledWith('joinRoom', 'r');
  expect(refresh).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(refresh).toHaveBeenCalledTimes(1);
  socket.emit('connect');
  expect(refresh).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(socket.emitWithAck).toHaveBeenCalledTimes(2);
  chat.disconnect(connection);
  expect(socket.disconnect).toHaveBeenCalledTimes(1);
  socket.emit('chatRevealed', { chatId: 'r' });
  socket.emit('newMessage', { roomId: 'r', text: 'later' });
  expect(receive).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalledTimes(2);
});

test('a rejected, timed out or superseded join cannot trigger a refresh', async () => {
  const { socket } = mockConnection();
  const refresh = jest.fn();
  chat.subscribe('me', 'r', jest.fn(), refresh);
  socket.emitWithAck.mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error('timeout'));
  socket.emit('connect');
  await Promise.resolve();
  socket.emit('connect');
  await Promise.resolve();
  expect(refresh).not.toHaveBeenCalled();
  socket.emit('connect');
  socket.emit('connect');
  await Promise.resolve();
  expect(refresh).toHaveBeenCalledTimes(1);
  chat.disconnect(socket);
});

test.each(['blur', 'switch'])('a late join after %s cannot refresh the old room', async reason => {
  const { socket } = mockConnection();
  const refresh = jest.fn();
  chat.subscribe('me', 'r', jest.fn(), refresh);
  socket.emit('connect');
  if (reason === 'blur') chat.disconnect(socket);
  else getToken.mockReturnValue('new-session');
  await Promise.resolve();
  expect(refresh).not.toHaveBeenCalled();
  expect(socket.disconnect).toHaveBeenCalledTimes(1);
});

test('join history fills the gap and keeps newer socket messages exactly once', () => {
  const missed = { id: 'first', text: 'hello' };
  const live = { id: 'second', text: 'hello' };
  const later = { id: 'third', text: 'another' };
  const current = { id: 'r', state: 'anonymous', noticeAt: 0, messages: [live, later] };
  const snapshot = { ...current, messages: [missed, { ...live }], noticeAt: 2 };
  const merged = mergeThread(current, snapshot);
  expect(merged.messages).toEqual([missed, live, later]);
  expect(merged.noticeAt).toBe(0);
  expect(mergeThread(merged, snapshot)).toEqual(merged);
  expect(mergeThread(current, { ...snapshot, id: 'another' })).toBe(current);
});

test.each(['waiting', 'incoming', 'declined', 'accepted'])(
  'older history cannot roll back %s consent or move the notice', state => {
    const partner = state === 'accepted' ? { name: 'Public' } : null;
    const current = { id: 'r', state, partner, noticeAt: 0, messages: [] };
    const snapshot = { ...current, state: 'anonymous', partner: null, noticeAt: 1, messages: [{ id: '1' }] };
    expect(mergeThread(current, snapshot)).toEqual({ ...current, messages: snapshot.messages });
  },
);

test('a consent change moves the notice without replacing a later message', () => {
  const current = { id: 'r', state: 'anonymous', partner: null, noticeAt: 0, messages: [{ id: '1' }, { id: '2' }] };
  const incoming = { ...current, state: 'incoming', noticeAt: 1, messages: [{ id: '1' }] };
  expect(mergeThread(current, incoming)).toEqual({ ...incoming, messages: current.messages });
});

test('messages and reveal events from unrelated rooms never enter the current room', () => {
  const { socket } = mockConnection();
  const receive = jest.fn();
  const refresh = jest.fn();
  chat.subscribe('me', 'here', receive, refresh);
  socket.emit('newMessage', { chatId: 'elsewhere', text: 'hidden' });
  socket.emit('newMessage', { roomId: 'elsewhere', text: 'hidden' });
  socket.emit('chatRevealed', { chatId: 'elsewhere' });
  socket.emit('consentChanged', { chatId: 'elsewhere' });
  expect(receive).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
  socket.emit('newMessage', {
    roomId: 'here', text: 'hello', sender: { _id: 'another', name: 'private' },
  });
  expect(receive).toHaveBeenCalledWith({ text: 'hello', mine: false });
  socket.emit('newMessage', { roomId: 'here', text: 'mine', mine: true });
  expect(receive).toHaveBeenCalledWith({ text: 'mine', mine: true });
  socket.emit('consentChanged', { chatId: 'here' });
  socket.emit('chatRevealed', { chatId: 'here' });
  expect(refresh).toHaveBeenCalledTimes(2);
  chat.disconnect(socket);
});

test('sending while disconnected fails without enqueueing a message for another session', async () => {
  const { socket, outbound } = mockConnection();
  socket.connected = false;
  await expect(chat.send('me', 'r', 'hello', socket)).rejects.toThrow();
  expect(outbound).not.toHaveBeenCalled();
  expect(socket.emitWithAck).not.toHaveBeenCalled();
  socket.connected = true;
  await chat.send('me', 'r', 'hello', socket);
  expect(socket.timeout).toHaveBeenCalledWith(10000);
  expect(socket.emitWithAck).toHaveBeenCalledWith('sendMessage', { roomId: 'r', text: 'hello' });
  socket.emitWithAck.mockResolvedValueOnce({ ok: false });
  await expect(chat.send('me', 'r', 'hello', socket)).rejects.toThrow();
});

test('inbox receives account updates including new rooms without subscribing to messages', () => {
  const { socket, outbound } = mockConnection();
  const refresh = jest.fn();
  chat.watchInbox(['one', 'two'], refresh);
  socket.emit('connect');
  expect(outbound).not.toHaveBeenCalledWith('joinRoom', expect.anything());
  expect(socket.emitWithAck).not.toHaveBeenCalled();
  socket.emit('inboxChanged');
  socket.emit('connect');
  expect(refresh).toHaveBeenCalledTimes(2);
  chat.disconnect(socket);
});

test('a missing session cannot connect and a replaced session cannot rejoin the old room', () => {
  getToken.mockReturnValueOnce(null);
  expect(() => chat.subscribe('me', 'r', jest.fn(), jest.fn())).toThrow();
  expect(io).not.toHaveBeenCalled();
  const { socket, outbound } = mockConnection();
  const receive = jest.fn();
  chat.subscribe('me', 'r', receive, jest.fn());
  getToken.mockReturnValue('different-session');
  socket.emit('connect');
  expect(socket.disconnect).toHaveBeenCalled();
  expect(outbound).not.toHaveBeenCalledWith('joinRoom', 'r');
  expect(socket.emitWithAck).not.toHaveBeenCalled();
  socket.emit('newMessage', { roomId: 'r', text: 'old' });
  expect(receive).not.toHaveBeenCalled();
});

test('old connections cannot read or send after switching accounts', async () => {
  const { socket } = mockConnection();
  const receive = jest.fn();
  chat.subscribe('me', 'r', receive, jest.fn());
  socket.emit('connect');
  getToken.mockReturnValue('another-account');
  socket.emit('newMessage', { roomId: 'r', text: 'private' });
  expect(receive).not.toHaveBeenCalled();
  expect(socket.disconnect).toHaveBeenCalled();
  await expect(chat.send('another-account', 'r', 'hi', socket)).rejects.toThrow();
  expect(socket.emitWithAck.mock.calls).toEqual([['joinRoom', 'r']]);
});
