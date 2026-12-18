import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, FlatList, Pressable, StyleSheet, TextInput, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../session';
import { DEMO } from '../config';
import { addComment, getFeed, onPostChange } from '../models/postModel';
import PostCard, { elapsed } from '../components/PostCard';
import { useMotionEnabled } from '../components/motion';
import { Avatar, Button, C, font, Icon, Page, Photo, T, TopBar } from '../components/ui';

export { Camera, Compose, Preview, Published } from './Publish';

function BrandHeader({ navigation }) {
  return (
    <View style={s.header}>
      <Photo src="logo" style={{ width: 38, height: 34 }} resizeMode="contain" />
      <T size={28} weight={800} color={C.dark} style={{ letterSpacing: -1.3 }}>Momenta</T>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('compose')} style={s.create} hitSlop={5}>
        <Icon name="plus" size={19} weight="bold" color={C.white} />
        <T size={15} weight={600} color={C.white}>New post</T>
      </Pressable>
    </View>
  );
}

function Loading() {
  const motion = useMotionEnabled();
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    if (!motion) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(Animated.sequence([1, 0.55].map(toValue =>
      Animated.timing(opacity, { toValue, duration: 670, useNativeDriver: true, isInteraction: false }))));
    loop.start();
    return () => loop.stop();
  }, [motion, opacity]);
  return (
    <Animated.View style={{ opacity, paddingHorizontal: 18 }} accessible accessibilityLabel="Loading feed">
      {[0, 1].map(key => (
        <View key={key}>
          <View style={s.skeletonAuthor}>
            <View style={s.skeletonFace} />
            <View style={{ gap: 10 }}>
              <View style={[s.placeholder, { width: 91, height: 15 }]} />
              <View style={[s.placeholder, { width: 112, height: 12, backgroundColor: C.neutral }]} />
            </View>
          </View>
          <View style={s.skeletonPhoto} />
          <View style={[s.placeholder, { width: 137, height: 18, marginTop: 22 }]} />
          <View style={[s.placeholder, { width: '80%', height: 15, marginTop: 23, marginBottom: 32 }]} />
        </View>
      ))}
    </Animated.View>
  );
}

export function Empty({ navigation, retry, feed = false }) {
  const leave = () => feed ? navigation.navigate('profile') : navigation.popTo('feed');
  return (
    <Page bottom={!feed} scroll contentContainerStyle={{ flexGrow: 1 }}>
      <TopBar title={retry ? 'Feed' : 'My moments'} onBack={feed ? leave : undefined} />
      <View style={s.empty}>
        <View style={s.halo}>
          <View style={s.disc}><Icon name={retry ? 'wifi-slash' : 'images'} size={84} color={C.violet} /></View>
          <Icon name="star-four" weight="fill" size={20} color={C.violet} style={{ position: 'absolute', left: -2, top: 16 }} />
          <Icon name="star-four" weight="fill" size={19} color="#FA967B" style={{ position: 'absolute', right: -4, bottom: 38 }} />
        </View>
        <T center size={27} weight={800} style={{ marginTop: 47, lineHeight: 44 }}>
          {retry ? 'Couldn’t load the feed' : 'Your first moment'}
        </T>
        <T center size={15.5} weight={400} color={C.grey} style={{ marginTop: 10, lineHeight: 26 }}>
          {retry ? 'Check your connection and try again.' : 'Your photos will appear here when you post them.'}
        </T>
      </View>
      <View style={{ paddingHorizontal: 18, paddingBottom: feed ? 12 : 36, gap: 18 }}>
        <Button label={retry ? 'Try again' : 'Share your first moment'} onPress={retry || (() => navigation.navigate('compose'))} />
        <Button label={feed ? 'My profile' : 'Back to feed'} kind="quiet" onPress={leave} />
      </View>
    </Page>
  );
}

export function Feed({ navigation }) {
  const { user } = useApp();
  const [posts, setPosts] = useState([]);
  const [status, setStatus] = useState('loading');
  const [createdId, setCreatedId] = useState(null);
  const list = useRef(null);
  const page = useRef(0);
  const hasMore = useRef(true);
  const request = useRef(null);

  const load = useCallback(async (number = 1) => {
    if (request.current || (number > 1 && !hasMore.current)) return;
    const token = {};
    request.current = token;
    setStatus(!page.current ? 'loading' : number === 1 ? 'refresh' : 'more');
    try {
      const data = await getFeed(user, number);
      if (request.current !== token) return;
      page.current = number;
      hasMore.current = data.hasMore;
      setPosts(current => {
        const all = number === 1 ? data.posts : [...current, ...data.posts];
        return [...new Map(all.map(post => [post._id, post])).values()];
      });
      if (number === 1) setCreatedId(null);
      setStatus('ready');
    } catch {
      if (request.current !== token) return;
      if (page.current) {
        setStatus('ready');
        Alert.alert('Couldn’t load the feed', 'Please try again.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Try again', onPress: () => load(number) },
        ]);
      } else {
        setStatus('error');
      }
    } finally {
      if (request.current === token) request.current = null;
    }
  }, [user]);

  useEffect(() => {
    load();
    return () => { request.current = null; };
  }, [load]);

  useEffect(() => onPostChange(user, (id, patch, created) => {
    if (!id) {
      load();
      return;
    }
    if (created) {
      request.current = null;
      setStatus('ready');
      setPosts(current => [patch, ...current.filter(post => post._id !== id)]);
      setCreatedId(id);
    } else {
      setPosts(current => current.map(post => post._id === id ? { ...post, ...patch } : post));
    }
  }), [load, user]);

  useFocusEffect(useCallback(() => {
    if (!createdId) return;
    list.current?.scrollToOffset({ offset: 0, animated: false });
    const timer = setTimeout(() => setCreatedId(null), 6500);
    return () => clearTimeout(timer);
  }, [createdId]));

  if (status === 'error') return <Empty navigation={navigation} feed retry={() => load()} />;
  if (!posts.length && status === 'ready') return <Empty navigation={navigation} feed />;
  return (
    <Page bottom={false}>
      <BrandHeader navigation={navigation} />
      {status === 'loading' ? <Loading /> : (
        <FlatList
          ref={list}
          data={posts}
          keyExtractor={post => post._id}
          renderItem={({ item }) => (
            <PostCard navigation={navigation} user={user} post={item} justPosted={createdId === item._id} />
          )}
          contentContainerStyle={{ paddingHorizontal: 18 }}
          ItemSeparatorComponent={() => <View style={s.separator} />}
          refreshing={status === 'refresh'}
          onRefresh={() => load()}
          onEndReached={() => load(page.current + 1)}
          onEndReachedThreshold={0.4}
          ListFooterComponent={status === 'more' ? <ActivityIndicator color={C.violet} style={{ margin: 16 }} /> : null}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Page>
  );
}

export function Comments({ navigation, route }) {
  const motion = useMotionEnabled();
  const { post } = route.params;
  const { user } = useApp();
  const [comments, setComments] = useState(post.comments);
  const [sent, setSent] = useState(null);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState(
    DEMO && post._id === 'wave' && !post.comments.some(comment => comment.author._id === user._id)
      ? 'Count me in next time!' : '',
  );
  const list = useRef(null);
  const enabled = !!draft.trim() && !sending;

  async function send() {
    if (!enabled) return;
    setSending(true);
    try {
      const updated = await addComment(user, post._id, draft);
      setComments(updated);
      setSent(updated.find(comment => comment.author._id === user._id));
      setDraft('');
      list.current?.scrollToOffset({ offset: 0, animated: motion });
    } catch {
      Alert.alert('Comment not sent', 'Try sending your comment again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Page>
      <TopBar title="Comments" />
      <Pressable style={s.summary} onPress={navigation.goBack} accessibilityRole="button">
        <Photo src={post.image} style={{ width: 82, height: 80, borderRadius: 14 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <T weight={700} numberOfLines={1} style={{ lineHeight: 24 }}>{post.author.name}</T>
          {!!post.text && <T size={15} weight={400} color={C.dark} numberOfLines={2} style={{ lineHeight: 22 }}>{post.text}</T>}
        </View>
      </Pressable>
      <View style={s.countRow}>
        <T size={18} weight={700}>{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</T>
        {!!sent && (
          <View style={s.ack} accessibilityLiveRegion="polite">
            <Icon name="check-circle" weight="fill" size={20} color={C.violet} />
            <T size={14} weight={600} color={C.violet}>Comment posted</T>
          </View>
        )}
      </View>
      <FlatList
        ref={list}
        data={comments}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 8 }}
        keyExtractor={(item, index) => item._id || String(index)}
        ListEmptyComponent={<T color={C.grey} center style={{ paddingVertical: 36 }}>No comments yet</T>}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <View style={[s.comment, sent === item && s.highlight]}>
            <Avatar size={42} src={item.author.profileImage} style={{ marginTop: 5 }} />
            <View style={[s.body, sent === item && { borderBottomWidth: 0 }]}>
              <View style={s.row}>
                <T weight={700} numberOfLines={1} style={{ flex: 1, lineHeight: 24 }}>{item.author.name}</T>
                <T size={12} weight={400} color={sent === item ? C.violet : C.grey}>{elapsed(item.createdAt)}</T>
              </View>
              <T size={15} weight={400} color={C.dark} style={{ lineHeight: 25, marginTop: 3 }}>{item.text}</T>
            </View>
          </View>
        )}
      />
      <View style={s.composer}>
        <View style={[s.inputShell, !!draft && s.filled]}>
          <Avatar src={user.profileImage} size={33} />
          <TextInput
            accessibilityLabel="Add a comment"
            style={s.input}
            value={draft}
            onChangeText={value => { setDraft(value); setSent(null); }}
            placeholder="Add a comment…"
            placeholderTextColor={C.grey}
            editable={!sending}
            onSubmitEditing={send}
            returnKeyType="send"
          />
        </View>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Post comment" disabled={!enabled}
          onPress={send} style={[s.send, !enabled && { backgroundColor: C.neutral }]}>
          {sending ? <ActivityIndicator color={C.violet} /> : (
            <Icon name="paper-plane-tilt" size={25} weight="fill" color={enabled ? C.white : C.grey} />
          )}
        </Pressable>
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, minHeight: 48, gap: 9, marginTop: 5, marginBottom: 21 },
  create: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minWidth: 108, minHeight: 39, borderRadius: 20, backgroundColor: C.violet, marginLeft: 'auto' },
  separator: { height: 18, borderTopWidth: 1, borderColor: C.border },
  skeletonAuthor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skeletonFace: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.border },
  placeholder: { alignSelf: 'flex-start', borderRadius: 9, backgroundColor: C.border },
  skeletonPhoto: { backgroundColor: C.neutral, borderRadius: 24, width: '100%', aspectRatio: 354 / 350, marginTop: 15 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  halo: { width: 204, height: 204, borderRadius: 102, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F4FF' },
  disc: { width: 162, height: 162, borderRadius: 81, alignItems: 'center', justifyContent: 'center', backgroundColor: C.light },
  summary: { marginHorizontal: 18, marginTop: 5, minHeight: 100, backgroundColor: C.neutral, borderRadius: 20, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 13 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, minHeight: 62 },
  ack: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  comment: { flexDirection: 'row', gap: 13, paddingHorizontal: 10, paddingTop: 10, minHeight: 80, marginBottom: 8 },
  body: { flex: 1, borderBottomWidth: 1, borderColor: C.border, paddingBottom: 12 },
  highlight: { backgroundColor: '#F4F1FF', borderRadius: 18 },
  composer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 22, paddingBottom: 16, gap: 10, borderTopWidth: 1, borderColor: C.border },
  inputShell: { flex: 1, flexDirection: 'row', paddingHorizontal: 9, alignItems: 'center', gap: 10, minHeight: 49, borderRadius: 25, borderWidth: 1, borderColor: C.neutral, backgroundColor: C.neutral },
  filled: { borderColor: '#DACFFA', backgroundColor: C.white },
  input: { flex: 1, fontFamily: font(400), fontSize: 15.5, includeFontPadding: false, color: C.ink, textAlign: 'left', writingDirection: 'ltr', minHeight: 47, paddingVertical: 0 },
  send: { width: 49, height: 49, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: C.violet },
});
