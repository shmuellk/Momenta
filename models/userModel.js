import api from '../api';
import { Platform } from 'react-native';
import { API_URL, DEMO } from '../config';
import * as demo from './demoAccounts';

// Keep private fields (e.g. server-side credential hashes) out of session and navigation state.
function publicUser(user) {
  if (!user?._id) return false;
  const { _id, name, userName, email, phone, profileImage, gender, twoFactorEnabled } = user;
  return { _id, name, userName, email, phone, profileImage, gender, twoFactorEnabled: twoFactorEnabled === true };
}

export function profileUpload(uri) {
  // The profile picker renders all crops as JPEG.
  return { uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri, type: 'image/jpeg', name: 'profile.jpg' };
}

function session(data) {
  const user = publicUser(data?.user);
  if (!user || typeof data.token !== 'string' || !data.token) throw new Error('Incomplete session');
  return { user, token: data.token };
}

async function login({ email, password }) {
  if (DEMO) {
    const user = await demo.login({ email, password });
    return user && { user };
  }
  try {
    const { data } = await api.post(`${API_URL}/users/login`, { email, password }, { timeout: 15000 });
    if (data.requiresTwoFactor) {
      if (!data.challengeId) throw new Error('Missing challenge');
      return { challengeId: data.challengeId };
    }
    return session(data);
  } catch (error) {
    if ([400, 401, 403, 404].includes(error.response?.status)) return false;
    throw error;
  }
}

async function completeLogin(challengeId, code) {
  if (DEMO || !challengeId) throw new Error('No active challenge');
  const { data } = await api.post(`${API_URL}/auth/second-factor`, { challengeId, code }, { timeout: 15000 });
  return session(data);
}

async function getUser(userId) {
  if (DEMO) return demo.getUser(userId);
  try {
    const { data } = await api.post(`${API_URL}/users/getUser`, { userId }, { timeout: 15000 });
    return publicUser(data.user);
  } catch {
    return false;
  }
}

async function updateUser({ userId, name, userName, email, phone, password, currentPassword }) {
  const payload = { userId };
  if (name) payload.name = name;
  if (userName) payload.userName = userName;
  if (DEMO && email) payload.email = email;
  if (phone) payload.phone = phone;
  if (password) payload.password = password;
  if (DEMO) return demo.save(payload);
  if (password) payload.currentPassword = currentPassword;
  try {
    const { data } = await api.put(`${API_URL}/users/update`, payload, { timeout: 15000 });
    return { ok: true, data: { user: publicUser(data?.user) } };
  } catch (error) {
    if (error.response?.status === 409) return { ok: false, duplicate: true };
    throw error;
  }
}

async function updateProfileImage(userId, profileImage) {
  if (DEMO) return demo.save({ userId, profileImage });
  const form = new FormData();
  form.append('userId', userId);
  form.append('profileImage', profileUpload(profileImage));
  const { data } = await api.post(`${API_URL}/users/updateProfileImage`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30000,
  });
  const uploaded = data?.user?.profileImage;
  return { ok: Boolean(uploaded), data: { user: { _id: userId, profileImage: uploaded } } };
}

async function getUsersComplit(searchText) {
  if (DEMO) return [];
  const { data } = await api.post(`${API_URL}/users/getUsersComplete`, { searchText }, { timeout: 15000 });
  return data;
}

export default { login, completeLogin, getUser, updateUser, updateProfileImage, getUsersComplit };
