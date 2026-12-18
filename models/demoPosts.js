import AsyncStorage from '@react-native-async-storage/async-storage';
import { persistPhoto } from '../config';

const demoKey = user => `momenta:demo:posts:v1:${user._id}`;

function initialPosts(user) {
  const now = Date.now();
  const ago = minutes => new Date(now - minutes * 60000).toISOString();
  const comments = [
    ['itay', 'הגל האחרון תמיד הכי טוב.', 2],
    ['noa', 'פשוט נשארתי במים עד השקיעה.', 4],
    ['maya', 'איך הצלחת לתפוס את האור הזה?', 5],
    ['yonatan', 'איזה חוף זה?', 8],
    ['yael', 'טוב, שכנעת אותי להוציא את הגלשן.', 9],
    ['noa', 'בשקיעה המים היו ממש נעימים.', 9],
    ['maya', 'הצבעים של השמיים יפים כל כך.', 9],
    ['itay', 'מתי הפעם הבאה?', 10],
    ['yael', 'אין על הים בשעה הזאת.', 10],
    ['yonatan', 'יש עוד תמונות מהגלישה?', 10],
    ['noa', 'איזה כיף שהיה לנו את כל החוף לעצמנו.', 11],
    ['itay', 'שקיעה של אוגוסט.', 11],
    ['maya', 'איזה רגע!', 11],
    ['yael', 'מדהים.', 12],
  ].map(([userId, text, minutes], index) => ({
    _id: `wave-${index}`, text, userId, createdAt: ago(minutes),
  }));

  const posts = [
    {
      _id: 'wave', userId: 'noa', imageUrl: 20, createdAt: ago(12),
      text: '״רק עוד גל אחד״, אמרתי לפני שעתיים.', likes: 128, likedBy: [user._id], comments,
    },
    {
      _id: 'road', userId: 'itay', imageUrl: 39, createdAt: ago(28),
      text: 'עצירה קטנה בדרך דרומה.', likes: 46, likedBy: [], comments: [],
    },
  ];
  if (user._id === 'dana') {
    const captions = ['היה שווה לקום מוקדם.', 'שעה לעצמי.', 'בסוף היום.', 'בדרך.', 'אור אחרון.', 'סוף שבוע.'];
    [40, 3, 15, 23, 6, 17].forEach((imageUrl, index) => posts.push({
      _id: `moment-${imageUrl}`, userId: user._id, imageUrl, createdAt: ago(1440 * (index + 1)),
      text: captions[index], likes: 0, likedBy: [], comments: [],
    }));
  }
  return posts;
}

async function readPosts(user) {
  const value = await AsyncStorage.getItem(demoKey(user));
  return value ? JSON.parse(value) : initialPosts(user);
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
