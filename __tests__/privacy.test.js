import api from '../api';
import { io } from 'socket.io-client';
import chat from '../models/chatModel';

jest.mock('../config', () => ({ DEMO: false, API_URL: 'https://example.invalid' }));
jest.mock('../api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  getToken: jest.fn(),
}));
jest.mock('socket.io-client', () => ({ io: jest.fn() }));
jest.mock('../models/userModel', () => ({}));
jest.mock('../models/demoChats', () => ({}));

const peer = { _id: 'peer', name: 'Hidden', profileImage: 'portrait', email: 'secret' };
const room = { _id: 'room', users: [{ _id: 'me' }, peer], isAnonymous: true };

beforeEach(() => jest.clearAllMocks());

test('server payloads cannot leak hidden identities into inbox rows or a pending request', async () => {
  api.get.mockResolvedValueOnce({ data: [room, { ...room, isAnonymous: undefined }] });
  const rows = await chat.inbox('me');
  expect(api.get).toHaveBeenCalledWith('/chat/me', { params: { summary: 1 } });
  expect(JSON.stringify(rows)).not.toMatch(/Hidden|portrait|secret/);
  api.get.mockResolvedValueOnce({ data: [room] }).mockResolvedValueOnce({ data: { shouldPrompt: true } });
  const thread = await chat.open('me', { chatId: 'room', hidden: true });
  expect(thread.state).toBe('incoming');
  expect(thread.partner).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
  expect(io).not.toHaveBeenCalled();
});

test('an accept action alone cannot unmask a partner without server confirmation', async () => {
  api.post.mockResolvedValueOnce({ data: { isRevealed: false } });
  api.get.mockResolvedValueOnce({ data: [room] }).mockResolvedValueOnce({ data: { pending: true } });
  const result = await chat.reveal('me', { id: 'room', state: 'incoming' }, 'accept');
  expect(api.post).toHaveBeenCalledWith('/chat/anonymous/respondReveal', { chatId: 'room', accept: true });
  expect(result.state).toBe('waiting');
  expect(result.partner).toBeFalsy();
});

test('after confirmed disclosure only the public profile is returned', async () => {
  api.get.mockResolvedValueOnce({ data: [{ ...room, isRevealed: true }] });
  const thread = await chat.open('me', { chatId: 'room', hidden: true });
  expect(thread.state).toBe('accepted');
  expect(thread.partner.name).toBe(peer.name);
  expect(thread.partner).not.toHaveProperty('email');
});

test('anonymous history works without sender IDs or a participant list', async () => {
  api.get.mockResolvedValueOnce({ data: [{
    _id: 'room', isAnonymous: true, shouldPrompt: false, declined: true,
    messages: [{ text: 'a', mine: true }, { text: 'b', mine: false }],
  }] });
  const thread = await chat.open('me', { chatId: 'room' });
  expect(api.get).toHaveBeenCalledWith('/chat/me', { params: { room: 'room' } });
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(thread.partner).toBeNull();
  expect(thread.state).toBe('declined');
  expect(thread.messages.map(row => row.mine)).toEqual([true, false]);
});

test('a reveal request cannot identify the sender, broadcast consent or accept itself', async () => {
  const socket = { emit: jest.fn() };
  api.post.mockResolvedValueOnce({ data: { pending: true } });
  const thread = await chat.reveal('me', { id: 'room', state: 'anonymous' }, 'request', socket);
  expect(api.post).toHaveBeenCalledWith('/chat/anonymous/requestReveal', { chatId: 'room' });
  expect(thread.state).toBe('waiting');
  await expect(chat.reveal('me', thread, 'accept', socket)).rejects.toThrow();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(socket.emit).not.toHaveBeenCalled();
});

test('mutual consent fetches a fresh public profile and does not trust stale identities', async () => {
  api.post.mockResolvedValueOnce({ data: { isRevealed: true, users: [peer] } });
  api.get.mockResolvedValueOnce({ data: [{
    ...room, isRevealed: true, users: [{ _id: 'me' }, { _id: 'fresh', name: 'New name' }],
  }] });
  const thread = await chat.reveal('me', { id: 'room', state: 'incoming' }, 'accept');
  expect(thread.state).toBe('accepted');
  expect(thread.partner.name).toBe('New name');
  expect(JSON.stringify(thread)).not.toMatch(/Hidden|portrait|secret/);
});
