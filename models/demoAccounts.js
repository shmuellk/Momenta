import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { persistPhoto } from '../config';

const storageKey = 'momenta:demo:accounts:v1';
export const demoLogin = { email: 'dana@example.com', password: 'Momenta1!' };
export const demoCode = '4286';
const sampleUser = {
  _id: 'dana', name: 'Dana Raz', userName: 'dana.raz',
  email: demoLogin.email, phone: '0500000000', profileImage: 32, gender: 'נקבה',
};

// This offline simulation only accepts test credentials. No passwords are saved.
async function credentials(password, salt = Crypto.randomUUID()) {
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + password);
  return { salt, hash };
}

async function load() {
  const stored = await AsyncStorage.getItem(storageKey);
  if (stored) {
    const accounts = JSON.parse(stored);
    const sample = accounts.find(({ user }) => user._id === sampleUser._id);
    if (sample?.user.name === 'דנה רז') sample.user.name = sampleUser.name;
    return accounts;
  }
  return [{ user: sampleUser, ...(await credentials(demoLogin.password)) }];
}

function conflicts(accounts, { _id, email, userName }) {
  return accounts.some(({ user }) => user._id !== _id && (
    user.email.toLowerCase() === email.toLowerCase() ||
    user.userName.toLowerCase() === userName.toLowerCase()
  ));
}

export async function available(user) {
  return !conflicts(await load(), user);
}

export async function login({ email, password }) {
  const account = (await load()).find(({ user }) => user.email.toLowerCase() === email.toLowerCase());
  if (!account) return false;
  const { hash } = await credentials(password, account.salt);
  return hash === account.hash ? account.user : false;
}

export async function getUser(id) {
  return (await load()).find(({ user }) => user._id === id)?.user || false;
}

export async function suggestedLogin() {
  const sample = (await load()).find(({ user }) => user._id === sampleUser._id);
  const { hash } = await credentials(demoLogin.password, sample.salt);
  // Do not suggest a stale password after the sample account is edited.
  return { email: sample.user.email, password: hash === sample.hash ? demoLogin.password : '' };
}

export async function save({ userId, password, ...patch }) {
  const accounts = await load();
  let account = accounts.find(({ user }) => user._id === userId);
  if (!account) {
    if (userId || !password) return { ok: false };
    account = { user: { _id: Crypto.randomUUID() } };
    accounts.push(account);
  }
  const user = { ...account.user, ...patch };
  if (conflicts(accounts, user)) return { ok: false, duplicate: true };
  if (typeof patch.profileImage === 'string') {
    user.profileImage = await persistPhoto(patch.profileImage);
  }
  if (password) Object.assign(account, await credentials(password));
  account.user = user;
  await AsyncStorage.setItem(storageKey, JSON.stringify(accounts));
  return { ok: true, data: { user } };
}
