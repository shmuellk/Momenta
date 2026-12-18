import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Pressable, StyleSheet, View } from 'react-native';
import { Avatar, C, Icon, Photo, T } from './ui';
import { MotionArt, useMotionEnabled } from './motion';
import { toggleLike } from '../models/postModel';

export function elapsed(date) {
  if (!date) return '';
  const minutes = Math.floor((Date.now() - Date.parse(date)) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 1) return 'Just now';
  if (minutes === 1) return '1 min ago';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return '1 hr ago';
  if (hours < 24) return `${hours} hr ago`;
  if (hours < 48) return 'Yesterday';
  return new Date(date).toLocaleDateString('en-US');
}

function Actions({ post, user, discuss }) {
  const [pending, setPending] = useState(false);
  const [burst, setBurst] = useState(false);
  const motion = useMotionEnabled();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!burst) return;
    if (!motion || !post.liked) {
      setBurst(false);
      return;
    }
    const pulse = Animated.sequence([
      Animated.timing(scale, { toValue: 1.26, duration: 110, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, speed: 25, bounciness: 8, useNativeDriver: true }),
    ]);
    pulse.start();
    return () => {
      pulse.stop();
      scale.setValue(1);
    };
  }, [burst, motion, post.liked, scale]);

  const others = new Map();
  for (const { author } of post.comments) {
    if (author.profileImage && author._id !== user._id && author._id !== post.author._id) {
      others.set(author._id, author.profileImage);
    }
  }
  async function like() {
    setPending(true);
    setBurst(false);
    try {
      await toggleLike(user, post);
      // A refresh or a recycled card with an existing like must never celebrate.
      if (!post.liked && motion) setBurst(true);
    } catch {
      Alert.alert('Couldn’t save your like', 'Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }
  return (
    <View style={s.actions}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={post.liked ? 'Unlike' : 'Like'}
        accessibilityState={{ selected: post.liked, disabled: pending }}
        onPress={like} disabled={pending} style={s.action}>
        <View pointerEvents="none" style={s.heart}>
          {burst && motion && post.liked && (
            <MotionArt name="like" style={s.burst} onFinish={() => setBurst(false)} />
          )}
          <Animated.View style={{ transform: [{ scale }] }}>
            <Icon name="heart" size={29} color={post.liked ? C.pink : C.ink} weight={post.liked ? 'fill' : 'regular'} />
          </Animated.View>
        </View>
        <T size={15} weight={700}>{post.likes}</T>
      </Pressable>
      <Pressable onPress={discuss} accessibilityRole="button" accessibilityLabel={`${post.comments.length} ${post.comments.length === 1 ? 'comment' : 'comments'}`} style={s.action}>
        <Icon name="chat-circle" size={26} />
        <T size={15} weight={700}>{post.comments.length}</T>
      </Pressable>
      {others.size > 0 && (
        <Pressable onPress={discuss} accessibilityRole="button" accessibilityLabel="View all comments" style={s.faces}>
          {[...others].slice(-3).map(([id, image]) => (
            <Avatar key={id} src={image} size={30} style={s.face} />
          ))}
        </Pressable>
      )}
    </View>
  );
}

export default function PostCard({ navigation, post, user, justPosted }) {
  const mine = post.author._id === user._id;
  const author = mine ? user : post.author;
  const discuss = () => navigation.navigate('comments', { post });
  const openAuthor = () => mine ? navigation.navigate('profile') : navigation.navigate('direct', { targetUser: author });
  const openPost = () => mine ? navigation.navigate('published', { post }) : discuss();

  function options() {
    const actions = [{ text: 'View all comments', onPress: discuss }];
    if (author._id) actions.push({ text: mine ? 'My profile' : 'Send message', onPress: openAuthor });
    actions.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(author.name, undefined, actions);
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Pressable onPress={openAuthor} disabled={!author._id} accessibilityRole="button" style={s.byline}>
          <Avatar src={author.profileImage} />
          <View style={s.identity}>
            <T numberOfLines={1} size={17} weight={700} style={{ lineHeight: 24 }}>{author.name}</T>
            <T size={13} color={C.grey} weight={400} style={{ lineHeight: 21 }}>{elapsed(post.createdAt)}</T>
          </View>
        </Pressable>
        <Pressable onPress={options} accessibilityLabel="Post options" accessibilityRole="button" style={s.more}>
          <Icon name="dots-three" weight="bold" color={C.dark} size={28} />
        </Pressable>
      </View>
      <Pressable onPress={openPost} accessibilityRole="button" accessibilityLabel={mine ? 'My moment' : 'Open comments'}>
        <Photo src={post.image} style={[s.photo, post.image === 39 && { aspectRatio: 354 / 240 }]} />
      </Pressable>
      {!justPosted && <Actions key={post._id} post={post} user={user} discuss={discuss} />}
      {!!post.text && <T size={justPosted ? 17 : 16} style={justPosted ? s.newCaption : s.caption}>{post.text}</T>}
      {justPosted && (
        <View style={s.success} accessibilityLiveRegion="polite">
          <Icon name="check-circle" size={20} weight="fill" color="#167957" />
          <T size={14} weight={600} color="#116345">Your moment is live</T>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  byline: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12, paddingRight: 21 },
  identity: { flex: 1 },
  more: { width: 44, height: 44, justifyContent: 'center' },
  card: { paddingBottom: 19 },
  photo: { width: '100%', height: 'auto', aspectRatio: 354 / 350, borderRadius: 24, marginTop: 13, backgroundColor: C.neutral },
  actions: { flexDirection: 'row', alignItems: 'center', minHeight: 46, marginTop: 3, gap: 29 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 46, minWidth: 64 },
  heart: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center' },
  burst: { position: 'absolute', width: 94, height: 94 },
  faces: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', height: 46, paddingLeft: 10 },
  face: { marginLeft: -10, borderColor: C.white, borderWidth: 2 },
  caption: { marginTop: 2, lineHeight: 24 },
  newCaption: { marginTop: 15, lineHeight: 27 },
  success: { marginTop: 10, paddingHorizontal: 15, minHeight: 34, backgroundColor: '#ECF9F2', borderRadius: 12, gap: 8, flexDirection: 'row', alignItems: 'center' },
});
