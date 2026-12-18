import api from '../api';
import { API_URL, DEMO } from '../config';
import * as demo from './demoAccounts';
import userModel, { profileUpload } from './userModel';

async function register(draft) {
  if (DEMO) {
    const ok = await demo.available(draft);
    return { ok, duplicate: !ok };
  }
  const form = new FormData();
  for (const key of ['name', 'userName', 'phone', 'email', 'gender', 'password']) {
    form.append(key, draft[key]);
  }
  form.append('imageProfile', profileUpload(draft.profileImage));
  try {
    await api.post(`${API_URL}/auth/register`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    return { ok: true };
  } catch (error) {
    if (error.response?.status === 409) return { ok: false, duplicate: true };
    throw error;
  }
}

async function resend({ email }) {
  if (!DEMO) await api.post(`${API_URL}/auth/resend`, { email }, { timeout: 15000 });
}

async function verify(draft, code) {
  if (DEMO) {
    if (code !== demo.demoCode) return { ok: false };
    return demo.save(draft);
  }
  const { email, password } = draft;
  try {
    const { data } = await api.post(`${API_URL}/auth/verify`, { email, code }, { timeout: 15000 });
    if (data?.verified !== true) return { ok: false };
  } catch (error) {
    if (error.response?.status === 409) return { ok: false, duplicate: true };
    if (error.response?.status === 410) return { ok: false, expired: true };
    if ([400, 401, 403, 422].includes(error.response?.status)) return { ok: false };
    throw error;
  }
  // Verification and login are separate operations. Once verified, a failed login
  // must offer a retry from the login screen rather than reusing a consumed code.
  const session = await userModel.login({ email, password }).catch(() => false);
  return { ok: true, data: session || {} };
}

async function otp(action, body) {
  if (DEMO) throw new Error('An active server session is required');
  const { data } = await api.post(`${API_URL}/auth/otp/${action}`, body, { timeout: 15000 });
  return data;
}

export default {
  register, resend, verify,
  setup: password => otp('setup', { password }),
  confirm: code => otp('confirm', { code }),
  disable: (password, code) => otp('disable', { password, code }),
};
