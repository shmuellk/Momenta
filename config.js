import * as FileSystem from 'expo-file-system';
import * as Crypto from 'expo-crypto';

// Expo inlines this value at bundle time. An unconfigured build never
// initializes a remote socket or submits a demo account to the server.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
export const DEMO = !API_URL;

export async function persistPhoto(uri) {
  if (typeof uri !== 'string' || !/^(file|content):/.test(uri)) return uri;
  const directory = FileSystem.documentDirectory + 'momenta/';
  if (uri.startsWith(directory)) return uri;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const suffix = uri.match(/\.(jpg|jpeg|png|webp|heic)(?:\?|$)/i)?.[1] || 'jpg';
  const to = directory + Crypto.randomUUID() + '.' + suffix;
  await FileSystem.copyAsync({ from: uri, to });
  return to;
}
