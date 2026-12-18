import { Platform } from 'react-native';
import axios from '../api';
import { API_URL, DEMO } from '../config';
import * as demo from './demoPosts';
import { contacts } from './demoContacts';
import userModel from './userModel';

const PAGE_SIZE = 5;
const endpoint = `${API_URL}/post`;
const requestOptions = { timeout: 15000 };

const idOf = value => String((typeof value === 'object' ? value?._id : value) ?? '');

function authorOf(person, id) {
  // Only public fields belong in navigation params or post data.
  return {
    _id: id,
    name: person?.name || person?.userName || 'משתמש',
    userName: person?.userName,
    profileImage: person?.profileImage,
  };
}

// The live API may supply either populated users or ids in both posts and comments.
async function normalize(posts, user) {
  const people = new Map([[idOf(user), user]]);
  for (const post of posts) {
    for (const { userId } of [post, ...(post.comments || [])]) {
      const id = idOf(userId);
      if (id && id !== idOf(user) && (!people.has(id) || userId.name)) {
        people.set(id, DEMO ? contacts[id] : userId.name ? userId : null);
      }
    }
  }
  await Promise.all([...people].map(async ([id, person]) => {
    if (!person && !DEMO) person = await userModel.getUser(id);
    people.set(id, authorOf(person, id));
  }));
  const record = item => ({
    _id: idOf(item), text: item.text || '', createdAt: item.createdAt,
    author: people.get(idOf(item.userId)) || authorOf(null, ''),
  });
  return posts.map(post => ({
    ...record(post),
    image: post.imageUrl,
    likes: post.likes ?? post.likedBy?.length ?? 0,
    liked: !!post.likedBy?.some(id => idOf(id) === idOf(user)),
    comments: (post.comments || []).map(record).reverse().sort((a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt)),
  }));
}

export async function getFeed(user, page = 1) {
  const start = (page - 1) * PAGE_SIZE;
  const raw = DEMO
    ? (await demo.postsFor(user)).slice(start, start + PAGE_SIZE)
    : (await axios.get(endpoint, { ...requestOptions, params: { page, limit: PAGE_SIZE } })).data.posts;
  return { posts: await normalize(raw, user), hasMore: raw.length === PAGE_SIZE };
}

export async function getProfilePosts(user) {
  const raw = DEMO
    ? (await demo.postsFor(user)).filter(post => idOf(post.userId) === idOf(user))
    : (await axios.get(`${endpoint}/user/${user._id}`, requestOptions)).data.posts;
  return normalize(raw, user);
}

// A successful mutation in a child screen updates the mounted feed without losing scroll position.
const listeners = new Map();
export function onPostChange(user, listener) {
  listeners.set(listener, user._id);
  return () => listeners.delete(listener);
}
function publishChange(user, id, patch, created = false) {
  listeners.forEach((account, listener) => {
    if (account === user._id) listener(id, patch, created);
  });
}

export async function toggleLike(user, post) {
  const data = DEMO
    ? await demo.like(user, post._id)
    : (await axios.post(`${endpoint}/${post._id}/like`, { userId: user._id }, requestOptions)).data;
  publishChange(user, post._id, {
    likes: data.likes,
    liked: data.likedBy?.some(id => idOf(id) === idOf(user)) ?? !post.liked,
  });
}

export async function addComment(user, postId, text) {
  const body = { userId: user._id, text: text.trim() };
  if (!body.text) throw new Error('Empty comment');
  const data = DEMO
    ? await demo.comment(user, postId, body)
    : (await axios.post(`${endpoint}/${postId}/comments`, body, requestOptions)).data;
  const [{ comments }] = await normalize([data], user);
  publishChange(user, postId, { comments });
  return comments;
}

export async function createPost(user, image, text) {
  const body = { userId: user._id, text: text.trim() };
  let raw;
  if (DEMO) {
    raw = await demo.create(user, image, body);
  } else {
    const form = new FormData();
    const uri = Platform.OS === 'ios' ? image.replace('file://', '') : image;
    form.append('photo', { uri, name: 'moment.jpg', type: 'image/jpeg' });
    form.append('userId', body.userId);
    form.append('text', body.text);
    const { data } = await axios.post(endpoint, form, {
      headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000,
    });
    raw = data?.post || data?.newPost || data;
  }
  const [post] = await normalize([{ ...body, imageUrl: image, createdAt: new Date().toISOString(), ...raw }], user);
  publishChange(user, post._id, post, true);
  return post;
}
