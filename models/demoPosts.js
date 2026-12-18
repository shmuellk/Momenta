import AsyncStorage from '@react-native-async-storage/async-storage';
import { persistPhoto } from '../config';

const demoKey = user => `momenta:demo:posts:v1:${user._id}`;

function initialPosts(user) {
  const now = Date.now();
  const ago = minutes => new Date(now - minutes * 60000).toISOString();
  const comments = [
    ['itay', 'The last wave is always the best.', 2],
    ['noa', 'I stayed in the water until sunset.', 4],
    ['maya', 'How did you catch that light?', 5],
    ['yonatan', 'Which beach is this?', 8],
    ['yael', 'Okay, you’ve convinced me to grab my board.', 9],
    ['noa', 'The water was so warm at sunset.', 9],
    ['maya', 'Look at those colors.', 9],
    ['itay', 'When’s the next session?', 10],
    ['yael', 'Best time of day for a swim.', 10],
    ['yonatan', 'Any more photos from the surf?', 10],
    ['noa', 'Loved having the whole beach to ourselves.', 11],
    ['itay', 'August sunsets.', 11],
    ['maya', 'What a moment!', 11],
    ['yael', 'Beautiful.', 12],
  ].map(([userId, text, minutes], index) => ({
    _id: `wave-${index}`, text, userId, createdAt: ago(minutes),
  }));

  const posts = [
    {
      _id: 'wave', userId: 'noa', imageUrl: 20, createdAt: ago(12),
      text: '“One more wave,” I said two hours ago.', likes: 128, likedBy: [user._id], comments,
    },
    {
      _id: 'road', userId: 'itay', imageUrl: 39, createdAt: ago(28),
      text: 'A quick stop on the way south.', likes: 46, likedBy: [], comments: [],
    },
  ];
  if (user._id === 'dana') {
    const captions = ['Worth getting up early for.', 'An hour to myself.', 'At the end of the day.', 'On the road.', 'Last light.', 'Weekend.'];
    [40, 3, 15, 23, 6, 17].forEach((imageUrl, index) => posts.push({
      _id: `moment-${imageUrl}`, userId: user._id, imageUrl, createdAt: ago(1440 * (index + 1)),
      text: captions[index], likes: 0, likedBy: [], comments: [],
    }));
  }
  return posts;
}

async function readPosts(user) {
  const value = await AsyncStorage.getItem(demoKey(user));
  const examples = initialPosts(user);
  if (!value) return examples;

  // Only built-in samples have fixed IDs. Keep the user's posts, comments,
  // timestamps and likes intact when opening an older offline demo.
  const posts = JSON.parse(value);
  for (const sample of examples) {
    const post = posts.find(item => item._id === sample._id && item.userId === sample.userId);
    if (!post) continue;
    post.text = sample.text;
    for (const reply of sample.comments) {
      const comment = post.comments.find(item => item._id === reply._id && item.userId === reply.userId);
      if (comment) comment.text = reply.text;
    }
  }
  return posts;
}

// Serialize read/modify/write so quick actions on different posts cannot erase each other.
let writes = Promise.resolve();
function editDemo(user, edit) {
  const result = writes.then(async () => {
    const posts = await readPosts(user);
    const changed = edit(posts);
    await AsyncStorage.setItem(demoKey(user), JSON.stringify(posts));
    return changed;
  });
  writes = result.catch(() => {});
  return result;
}

export async function postsFor(user) {
  await writes;
  return readPosts(user);
}

export function like(user, postId) {
  return editDemo(user, posts => {
    const item = posts.find(entry => entry._id === postId);
    const liked = item.likedBy.includes(user._id);
    item.likedBy = liked ? item.likedBy.filter(id => id !== user._id) : [...item.likedBy, user._id];
    item.likes += liked ? -1 : 1;
    return item;
  });
}

export function comment(user, postId, body) {
  return editDemo(user, posts => {
    const post = posts.find(item => item._id === postId);
    post.comments.push({ ...body, _id: `comment-${Date.now()}`, createdAt: new Date().toISOString() });
    return post;
  });
}

export async function create(user, image, body) {
  const imageUrl = typeof image === 'number' ? image : await persistPhoto(image);
  return editDemo(user, posts => {
    const post = {
      ...body, _id: `post-${Date.now()}`, imageUrl, createdAt: new Date().toISOString(),
      likes: 0, likedBy: [], comments: [],
    };
    // Retire the untouched profile placeholder when publishing the same sample.
    if (imageUrl === 40) {
      const seed = posts.findIndex(item => item._id === 'moment-40' && !item.likes && !item.comments.length);
      if (seed !== -1) posts.splice(seed, 1);
    }
    posts.unshift(post);
    return post;
  });
}
