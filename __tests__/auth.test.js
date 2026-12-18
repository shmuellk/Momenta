import api from '../api';
import auth from '../models/authModel';
import users from '../models/userModel';

jest.mock('../config', () => ({ DEMO: false, API_URL: 'https://example.invalid' }));
jest.mock('../api', () => ({ post: jest.fn(), put: jest.fn() }));
jest.mock('../models/demoAccounts', () => ({}));

const login = { email: 'test@example.invalid', password: 'test-password' };
const session = {
  user: { _id: '1', name: 'אורי', twoFactorEnabled: true, password: 'private', factorSecret: 'private' },
  token: 'test-session',
};
const challengeId = 'pending-challenge';
const code = '012345';

beforeEach(() => jest.resetAllMocks());

test('a challenge never opens a session, even with extra fields in the response', async () => {
  api.post.mockResolvedValueOnce({ data: { ...session, requiresTwoFactor: true, challengeId } });
  expect(await users.login(login)).toEqual({ challengeId });
  api.post.mockResolvedValueOnce({ data: { requiresTwoFactor: true } });
  await expect(users.login(login)).rejects.toThrow('Missing challenge');
  api.post.mockRejectedValueOnce({ response: { status: 401 } });
  expect(await users.login(login)).toBe(false);
});

test.each([code, 'A012B345C678D901E234'])('second factor %s opens a sanitized session', async value => {
  api.post.mockResolvedValueOnce({ data: session });
  const result = await users.completeLogin(challengeId, value);
  expect(api.post).toHaveBeenCalledWith('https://example.invalid/auth/second-factor',
    { challengeId, code: value }, expect.any(Object));
  expect(result).toEqual({
    user: { _id: '1', name: 'אורי', twoFactorEnabled: true }, token: session.token,
  });
});

test('a missing session token or expired second factor cannot return an account', async () => {
  api.post.mockResolvedValueOnce({ data: { user: session.user } });
  await expect(users.login(login)).rejects.toThrow('Incomplete session');
  api.post.mockRejectedValueOnce({ response: { status: 410 } });
  await expect(users.completeLogin(challengeId, code)).rejects.toMatchObject({ response: { status: 410 } });
});

test('email verification only submits the login password after verified=true', async () => {
  api.post.mockRejectedValueOnce({ response: { status: 410 } });
  expect(await auth.verify(login, code)).toMatchObject({ ok: false });
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post.mock.calls[0][1]).toEqual({ email: login.email, code });
  api.post.mockResolvedValueOnce({ data: { verified: true } }).mockResolvedValueOnce({ data: session });
  expect(await auth.verify(login, code)).toMatchObject({ ok: true, data: { token: session.token } });
  expect(api.post.mock.calls[2][1]).toEqual(login);
});

test('activation remains complete when automatic login fails', async () => {
  api.post.mockResolvedValueOnce({ data: { verified: true } }).mockRejectedValueOnce(new Error('offline'));
  expect(await auth.verify(login, code)).toEqual({ ok: true, data: {} });
});

test('authenticator pairing, recovery, and disabling use separate requests', async () => {
  const setup = { secret: 'test-secret', uri: 'otpauth://totp/demo' };
  const recoveryCodes = ['ABCD-1234-ABCD-1234-ABCD'];
  api.post.mockResolvedValueOnce({ data: setup }).mockResolvedValueOnce({ data: { recoveryCodes } })
    .mockResolvedValueOnce({ data: { ok: true } });
  expect(await auth.setup(login.password)).toEqual(setup);
  expect(await auth.confirm(code)).toEqual({ recoveryCodes });
  await auth.disable(login.password, recoveryCodes[0]);
  expect(api.post.mock.calls.map(([url, body]) => [url, body])).toEqual([
    ['https://example.invalid/auth/otp/setup', { password: login.password }],
    ['https://example.invalid/auth/otp/confirm', { code }],
    ['https://example.invalid/auth/otp/disable', { password: login.password, code: recoveryCodes[0] }],
  ]);
});

test('profile edits keep the verified email and only include credentials on password change', async () => {
  api.put.mockResolvedValue({ data: session });
  const userId = '1';
  const currentPassword = login.password;
  await users.updateUser({ userId, currentPassword, email: 'changed@example.invalid', userName: 'uri' });
  expect(api.put.mock.calls[0][1]).toEqual({ userId, userName: 'uri' });
  const update = { userId, currentPassword, password: 'updated-password' };
  await users.updateUser(update);
  expect(api.put.mock.calls[1][1]).toEqual(update);
});
