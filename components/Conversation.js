import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import moment from 'moment';
import { Avatar, Button, C, Duo, Icon, Photo, T } from './ui';
import { Enter, MotionArt, useMotionEnabled } from './motion';

export const handle = person => person?.userName ? '@' + person.userName.replace(/^@/, '') : '';
const masked = thread => thread.state !== 'direct' && thread.state !== 'accepted';
export const displayName = thread => masked(thread) ? 'Anonymous chat'
  : thread.partner?.name || thread.partner?.userName || 'Direct chat';

export function useCompactChat() {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  return height - bottom < 795;
}

export function messageTime(message, inbox = false) {
  if (message?.time) return message.time;
  if (!message?.createdAt) return '';
  const when = moment(message.createdAt);
  if (!when.isValid()) return '';
  if (!inbox || when.isSame(moment(), 'day')) return when.format('H:mm');
  return when.isSame(moment().subtract(1, 'day'), 'day') ? 'Yesterday' : when.format('MMM D');
}

export function messageDay(message) {
  if (!message.createdAt) return message.time === 'Yesterday' ? 'Yesterday' : 'Today';
  const when = moment(message.createdAt);
  if (!when.isValid() || when.isSame(moment(), 'day')) return 'Today';
  return when.isSame(moment().subtract(1, 'day'), 'day') ? 'Yesterday' : when.format('MMM D, YYYY');
}

export function Portrait({ thread, size }) {
  return <Avatar src={masked(thread) ? 'violet' : thread.partner?.profileImage} size={size} />;
}

export function ConversationHeader({ thread, back, more, compact }) {
  const hidden = masked(thread);
  return (
    <View style={[s.header, compact && { height: 64 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={s.item}>
        <Icon name="caret-left" weight="bold" size={26} />
      </Pressable>
      <Portrait thread={thread} size={46} />
      <View style={s.titles}>
        <T size={18} weight={700} style={{ lineHeight: 28 }} numberOfLines={1}>{displayName(thread)}</T>
        <View style={s.subtitle}>
          {hidden && <Icon name="eye-slash" color={C.grey} size={17} />}
          <T color={C.grey} weight={400} size={13} numberOfLines={1}>
            {hidden ? 'Profiles hidden' : handle(thread.partner)}
          </T>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Chat options" onPress={more}
        style={[s.item, { marginRight: 11 }]}>
        <Icon name="dots-three" size={31} weight="bold" />
      </Pressable>
    </View>
  );
}

export function ChatOptions({ visible, title, close, search, inbox }) {
  const { bottom } = useSafeAreaInsets();
  const motion = useMotionEnabled();
  return (
    <Modal visible={visible} animationType={motion ? 'fade' : 'none'} transparent statusBarTranslucent onRequestClose={close}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={close} />
        <View style={[s.sheet, { paddingBottom: Math.max(38, bottom) }]}>
          <View style={s.grabber} />
          <T weight={700} size={22} center numberOfLines={1} style={{ lineHeight: 35, marginBottom: 23 }}>{title}</T>
          <Button label="Start a new chat" onPress={search} />
          <Button label="All chats" kind="secondary" onPress={inbox} style={{ marginTop: 11 }} />
          <Button label="Back to chat" kind="quiet" onPress={close} style={{ marginTop: 6 }} />
        </View>
      </View>
    </Modal>
  );
}

export function Bubble({ item, compact, arrivals }) {
  const { text, mine } = item;
  const [enter] = useState(() => arrivals?.has(item));
  // Consume once on mount so FlatList can recycle this row without a replay.
  useEffect(() => { arrivals?.delete(item); }, [arrivals, item]);
  const bubble = (
    <View style={[s.bubble, compact && s.smallBubble, mine && s.mine]}>
      <T weight={400} size={15.5} color={mine ? C.white : C.ink} style={{ lineHeight: 24 }}>{text}</T>
      <T size={11} color={mine ? '#EDE8FF' : C.grey} style={{ lineHeight: 19 }}>{messageTime(item)}</T>
    </View>
  );
  return enter ? <Enter duration={260} fromY={12} fromScale={0.98}>{bubble}</Enter> : bubble;
}

function Consent({ ask, act, busy }) {
  const compact = useCompactChat();
  return (
    <View style={[s.card, compact && { marginTop: 6, marginBottom: 8 }]}>
      <Photo src="consent" style={s.background} resizeMode="stretch" />
      <Duo size={compact ? 120 : 140} style={{ alignSelf: 'center' }} />
      <T center weight={800} size={ask ? 22 : 23} color={C.dark} style={{ lineHeight: 36 }}>
        {ask ? 'Share profiles?' : 'Reveal your profiles?'}
      </T>
      <T center weight={400} size={14} color="#504D67" style={[s.details, compact && { marginBottom: 10 }]}>
        {ask ? 'You’ll see each other’s names and photos only if you both agree.' : 'They’d like to share profiles. If you agree, you’ll both see each other’s names and photos.'}
      </T>
      <Button label={ask ? 'Send request' : 'Yes, share my profile'} style={s.confirm}
        onPress={() => act(ask ? 'request' : 'accept')} loading={busy} />
      <Button label={ask ? 'Cancel' : 'Stay anonymous'} kind="secondary" style={s.reject}
        onPress={() => act(ask ? 'cancel' : 'decline')} disabled={busy} />
    </View>
  );
}

function Result({ thread, user, wasHidden }) {
  const accepted = thread.state === 'accepted';
  const motion = useMotionEnabled();
  const [unlocking, setUnlocking] = useState(accepted && wasHidden && motion);
  const finish = useCallback(() => setUnlocking(false), []);
  useEffect(() => { if (!motion) finish(); }, [motion, finish]);
  const names = [thread.partner, user].map(person => (person?.name || person?.userName || '').split(' ')[0]);
  const title = names.every(Boolean) ? 'Hi, ' + names.join(' and ') + '!' : 'Nice to meet you';
  return (
    <View style={[s.card, { minHeight: 184 }]}>
      <Photo src="consent" style={s.background} resizeMode="stretch" />
      {accepted ?
        <View style={s.stage}>
          <Enter enabled={unlocking} style={s.pair} delay={650} duration={390} fromY={5} fromScale={0.82}>
            <Icon name="star-four" weight="fill" color="#9270FF" size={16} style={{ marginRight: 5 }} />
            <View style={s.ring}><Avatar size={66} src={thread.partner?.profileImage} /></View>
            <View style={[s.ring, { marginLeft: -14 }]}><Avatar size={66} src={user.profileImage} /></View>
            <Icon name="star-four" weight="fill" color="#F48671" size={20} style={{ marginLeft: 2, marginBottom: 31 }} />
            <View style={s.check}><Icon name="check" weight="bold" size={18} color={C.white} /></View>
          </Enter>
          {unlocking && motion && <MotionArt name="unlock" style={s.lock} onFinish={finish} />}
        </View> :
        <Duo size={146} style={{ marginTop: 5, alignSelf: 'center' }} />}
      <T center size={21} weight={800} style={{ lineHeight: 30, marginTop: 6, marginHorizontal: 9 }}>
        {accepted ? title : 'Still anonymous'}
      </T>
      <T center size={14.5} weight={400} color="#504D67" style={{ lineHeight: 26, marginTop: 5, marginHorizontal: 9 }}>
        {accepted ? 'You both chose to share your profiles.' : 'Your names and photos are still hidden.'}
      </T>
    </View>
  );
}

export function PrivacyNotice({ user, thread, busy, act, search }) {
  const state = thread.state;
  // A previously revealed room opens quietly. Only a confirmed transition
  // from a hidden notice in this room can trigger the unlock.
  const [wasHidden] = useState(masked(thread));
  if (state === 'incoming' || state === 'ask') return <Consent ask={state === 'ask'} act={act} busy={busy} />;
  if (state === 'accepted' || state === 'declined') return <Result thread={thread} user={user} wasHidden={wasHidden} />;
  const waiting = state === 'waiting';
  return (
    <View style={{ marginTop: 38, marginBottom: waiting ? 31 : 10 }}>
      <View style={s.strip}>
        <View style={s.symbol}>
          <Icon name={waiting ? 'hourglass-medium' : 'eye-slash'} color={C.violet} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight={700} color="#3E288C" style={{ lineHeight: 26 }}>
            {waiting ? 'Request sent' : 'You’re both anonymous'}
          </T>
          <T size={14} weight={400} color="#574C7C" style={{ lineHeight: 22 }}>
            {waiting ? 'You’ll stay anonymous until they agree.' : 'Ask to share your profiles with each other.'}
          </T>
        </View>
      </View>
      {!waiting && <>
        <Button label="Ask to share profiles" kind="secondary" onPress={() => act('ask')} style={{ marginTop: 19 }} />
        <Button label="Find a new chat" kind="quiet" onPress={search} style={{ marginTop: 8 }} />
      </>}
    </View>
  );
}

const s = StyleSheet.create({
  background: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.white,
    height: 70, paddingLeft: 3, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.border },
  item: { width: 44, height: 50, justifyContent: 'center', alignItems: 'center', marginRight: 6 },
  titles: { flex: 1, marginLeft: 11 },
  subtitle: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 22 },
  overlay: { backgroundColor: 'rgba(24,22,40,0.4)', flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: C.white, paddingHorizontal: 18 },
  grabber: { width: 52, height: 5, borderRadius: 3, backgroundColor: '#D9D8E2',
    alignSelf: 'center', marginTop: 11, marginBottom: 20 },
  bubble: { alignSelf: 'flex-start', maxWidth: '88%', paddingHorizontal: 15, paddingTop: 5, paddingBottom: 6,
    backgroundColor: C.white, marginBottom: 10, borderRadius: 20 },
  smallBubble: { marginBottom: 7, paddingTop: 4, paddingBottom: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.violet },
  card: { backgroundColor: C.light, borderRadius: 25, overflow: 'hidden', marginTop: 12, marginBottom: 30 },
  details: { marginHorizontal: 8, lineHeight: 22, marginBottom: 14 },
  confirm: { borderRadius: 15, height: 46, marginHorizontal: 17 },
  reject: { borderRadius: 14, height: 44, marginHorizontal: 17, marginTop: 6, marginBottom: 10 },
  stage: { height: 99, alignItems: 'center' },
  lock: { position: 'absolute', width: 140, height: 140, top: -20 },
  pair: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', height: 99, paddingTop: 5 },
  ring: { borderRadius: 36, backgroundColor: C.white, padding: 3 },
  check: { width: 30, height: 30, backgroundColor: C.violet, borderRadius: 15, alignItems: 'center',
    justifyContent: 'center', position: 'absolute', left: 71, top: 68 },
  strip: { flexDirection: 'row', backgroundColor: C.light, borderRadius: 20, minHeight: 76,
    alignItems: 'center', paddingLeft: 14, paddingRight: 6, gap: 12 },
  symbol: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.white,
    alignItems: 'center', justifyContent: 'center' },
});
