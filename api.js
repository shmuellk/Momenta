import axios from 'axios';
import { API_URL, DEMO } from './config';

// Live sessions stay in memory. Never attach this token to an image URL,
// third-party origin, or another server selected by an absolute URL.
let token = null;
let expireSession;
export const getToken = () => token;
export function setToken(value) {
  token = value || null;
}
export function onExpired(listener) {
  expireSession = listener;
  return () => { if (expireSession === listener) expireSession = null; };
}

const api = axios.create({ baseURL: API_URL, timeout: 15000 });
api.interceptors.request.use(request => {
  const url = api.getUri(request);
  const secure = /^https:\/\//i.test(API_URL);
  const local = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(API_URL);
  if (DEMO || (!secure && !local) || !url.startsWith(API_URL + '/')) {
    throw new Error('Expected HTTPS or a local development API');
  }
  if (token) request.headers.set('Authorization', 'Bearer ' + token);
  return request;
});
api.interceptors.response.use(undefined, error => {
  // A late response from a previous account must not log out a new session.
  if (token && error.response?.status === 401 &&
      error.config?.headers?.get('Authorization') === 'Bearer ' + token &&
      error.response?.data?.code === 'UNAUTHORIZED') {
    setToken(null);
    expireSession?.();
  }
  return Promise.reject(error);
});
export default api;
