import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, TextInput,
  useWindowDimensions, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Avatar, Button, C, font, Icon, Mascot, Page, Photo, T, TopBar } from '../components/ui';
import { MotionArt, useMotionEnabled } from '../components/motion';
import { useApp } from '../session';
import chat from '../models/chatModel';
import { displayName, handle, messageTime, Portrait, useCompactChat } from '../components/Conversation';
export { default as Direct } from './ChatRoomScreen';

const retry = 'לא הצלחנו לטעון את השיחות. לחצו לניסיון נוסף';

function ConversationRow({ item, onPress, last }) {
  const incoming = item.state === 'incoming';
  const message = item.messages[item.messages.length - 1];
  const time = incoming && !item.updatedAt ? '9:41' : messageTime(message, true);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.row}>
      <Portrait thread={item} size={54} />
      <View style={s.copy}>
        <T size={17} weight={700} color={C.dark} numberOfLines={1} style={{ lineHeight: 26 }}>
          {displayName(item)}
        </T>
        <T size={14.5} weight={item.unread ? 500 : 400} numberOfLines={1}
          style={{ lineHeight: 24 }} color={incoming ? C.violet : item.unread ? C.ink : C.grey}>
          {incoming ? 'בקשה לחשיפת פרופילים' : message?.text || 'התחלת שיחה'}
        </T>
      </View>
      <View style={{ alignItems: 'flex-start', minWidth: 42, height: 49 }}>
        <T size={12} ltr={!/[א-ת]/.test(time)} weight={item.unread ? 700 : 500}
          color={item.unread ? C.violet : C.grey} style={{ lineHeight: 21 }}>{time}</T>
        {item.unread > 0 && <View style={s.badge}>
          <T center size={12} weight={700} color={C.white} ltr>{item.unread > 99 ? '99+' : item.unread}</T>
        </View>}
      </View>
      {!last && <View style={s.divider} />}
    </Pressable>
  );
}

const bannerStars = [[18, 26, 16], [139, 19, 11], [79, 20, 8], [65, 111, 10], [147, 94, 18, '#FFDFAD'], [4, 90, 6]];
const matchStars = [[60, 44, 26], [298, 62, 12], [305, 153, 24], [47, 190, 16], [175, 40, 10], [195, 202, 14]];
const orbitStars = [[28, 61, 19], [304, 41, 12], [302, 118, 21, '#FFDFAD'], [57, 133, 9], [171, 188, 16]];

function Spotlight({ onPress, compact }) {
  const small = Boolean(onPress);
  const motion = useMotionEnabled();
  const matching = !small && motion;
  const stars = small ? bannerStars : matching ? orbitStars : matchStars;
  const { width } = useWindowDimensions();
  const scale = Math.min(1, (width - 36) / 354);
  const orbitSizes = small ? [106, 140, 176, 220] : [218, 284, 350, 416];
  const center = small ? [96, 61] : [177, 126];
  const art = (
    <View style={[s.spotlight, !small && s.matchArt, compact && s.smallArt]}>
      <Photo src="feature" style={s.background} resizeMode="stretch" />
      <View style={{ width: 354, height: small ? 134 : 252, transform: [{ scale }] }}>
        {orbitSizes.map(size => (
          <View key={size} style={[s.orbit, {
            width: size, height: size, borderRadius: size / 2,
            left: center[0] - size / 2, top: center[1] - size / 2, opacity: small ? 0.1 : 0.2,
          }]} />
        ))}
        {matching ? <>
          <Mascot name="lilac" size={127} style={{ position: 'absolute', left: 9, top: 118 }} />
          <Mascot name="peach" size={114} style={{ position: 'absolute', right: 12, top: 129 }} />
          <MotionArt name="match" loop style={s.bubbles} />
        </> : <>
          <Mascot name="lilac" size={small ? 111 : 174}
            style={{ position: 'absolute', left: small ? 4 : 28, top: small ? 20 : 39 }} />
          <Mascot name="peach" size={small ? 94 : 165}
            style={{ position: 'absolute', left: small ? 65 : 140, top: small ? 23 : 53 }} />
        </>}
        {stars.map(([left, top, size, color = C.white]) => (
          <Icon key={left} name="star-four" weight="fill" size={size} color={color}
            style={{ position: 'absolute', left, top }} />
        ))}
        {small && <View style={s.bannerCopy}>
          <T color={C.white} weight={800} size={23} style={{ lineHeight: 33 }}>שיחה אנונימית</T>
          <T color={C.white} weight={400} size={14.5} style={{ lineHeight: 23 }}>מתחילים בלי שם או תמונה</T>
          <View style={s.start}>
            <Icon name="arrow-left" weight="bold" size={18} color="#4D2CC3" />
            <T size={14} weight={700} color="#4624BD">כניסה לשיחה</T>
          </View>
        </View>}
      </View>
    </View>
  );
  return small ? <Pressable onPress={onPress} accessibilityRole="button">{art}</Pressable> : art;
}

export function Inbox({ navigation }) {
  const { user, setUnread } = useApp();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const reload = () => setRefresh(n => n + 1);
  useFocusEffect(useCallback(() => {
    let active = true;
    let socket, timer;
    setLoading(true);
    let sequence = 0;
    function scheduleUpdate() {
      clearTimeout(timer);
      timer = setTimeout(load, 200);
    }
    async function load() {
      const request = ++sequence;
      try {
        const items = await chat.inbox(user._id);
        if (!active || request !== sequence) return;
        setRows(items);
        setError(false);
        setUnread(items.some(item => item.unread > 0));
        if (!socket) socket = chat.watchInbox(items.map(item => item.id), scheduleUpdate);
      } catch {
        if (active && request === sequence) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
      chat.disconnect(socket);
    };
  }, [user._id, setUnread, refresh]));

  const search = () => navigation.navigate('search');
  return (
    <Page bottom={false}>
      <FlatList
        data={rows}
        showsVerticalScrollIndicator={false}
        refreshing={loading && rows.length > 0}
        onRefresh={reload}
        contentContainerStyle={s.inset}
        keyExtractor={item => item.id}
        ListHeaderComponent={<>
          <View style={s.title}>
            <Pressable accessibilityLabel="שיחה חדשה" accessibilityRole="button" testID="new-chat"
              hitSlop={6} onPress={search} style={s.pen}>
              <Icon name="note-pencil" color={C.violet} />
            </Pressable>
            <T size={33} weight={800} style={{ letterSpacing: -0.65 }}>שיחות</T>
          </View>
          <Pressable onPress={search} accessibilityRole="button" style={s.search}>
            <Icon name="magnifying-glass" size={22} color={C.grey} />
            <T weight={400} color={C.grey}>חיפוש אנשים</T>
          </Pressable>
          <Spotlight onPress={() => navigation.navigate('match')} />
          {error && <Button label={retry} kind="quiet" onPress={reload} />}
        </>}
        ListEmptyComponent={loading ? <ActivityIndicator color={C.violet} /> : !error
          ? <Button label="שיחה חדשה" kind="quiet" onPress={search} /> : null}
        renderItem={({ item, index }) => (
          <ConversationRow item={item} last={index === rows.length - 1}
            onPress={() => navigation.navigate('direct', {
              chatId: item.id, hidden: item.state !== 'direct' && item.state !== 'accepted',
            })} />
        )}
      />
    </Page>
  );
}

export function Search({ navigation }) {
  const { user } = useApp();
  const [value, setValue] = useState('');
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('');
  const [refresh, setRefresh] = useState(0);
  const query = value.trim();

  useEffect(() => {
    setResults([]);
    if (!query) {
      setStatus('');
      return;
    }
    setStatus('loading');
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const people = await chat.search(user._id, query);
        if (active) {
          setResults(people);
          setStatus(people.length ? '' : 'empty');
        }
      } catch {
        if (active) setStatus('error');
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, user._id, refresh]);

  function start(person) {
    Keyboard.dismiss();
    const { _id, userName, name, profileImage } = person;
    navigation.replace('direct', { targetUser: { _id, userName, name, profileImage } });
  }

  return (
    <Page bottom={false}>
      <TopBar title="שיחה חדשה" />
      <View style={[s.inset, { flex: 1 }]}>
        <View style={[s.search, { height: 50, marginTop: 15 }]}>
          <Icon name="magnifying-glass" size={23} color={C.grey} />
          <TextInput autoFocus placeholder="חיפוש אנשים" accessibilityLabel="חיפוש אנשים"
            returnKeyType="search" placeholderTextColor={C.grey} autoCorrect={false}
            style={[s.input, { fontFamily: font() }]} value={value} onChangeText={setValue} />
          {!!value && <Pressable accessibilityRole="button" accessibilityLabel="ניקוי החיפוש"
            hitSlop={10} onPress={() => setValue('')}>
            <Icon name="x-circle" weight="fill" color={C.grey} size={22} />
          </Pressable>}
        </View>
        {!!query && <T size={18} weight={700} style={{ marginTop: 27, lineHeight: 32 }}>תוצאות החיפוש</T>}
        <FlatList
          contentContainerStyle={{ paddingBottom: 52 }}
          data={results} keyboardShouldPersistTaps="handled" keyExtractor={person => person._id}
          ListEmptyComponent={<View>
            {status === 'loading' && <ActivityIndicator color={C.violet} />}
            {status === 'error' && <Button kind="quiet" label="החיפוש נכשל. נסו שוב" onPress={() => setRefresh(n => n + 1)} />}
            {status === 'empty' && <T center color={C.grey}>לא נמצאו תוצאות</T>}
          </View>}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" style={[s.row, { height: 79 }]} onPress={() => start(item)}>
              <Avatar src={item.profileImage} size={54} />
              <View style={s.copy}>
                <T size={17} weight={700} numberOfLines={1}>{item.name || item.userName}</T>
                <T ltr color={C.grey} size={14} style={{ textAlign: 'right' }}>{handle(item)}</T>
              </View>
              <Icon name="chat-circle" size={26} color={C.violet} style={{ marginLeft: 8 }} />
              <View style={s.divider} />
            </Pressable>
          )}
          ListFooterComponent={
            <Pressable accessibilityRole="button" onPress={() => navigation.replace('match')} style={s.suggestion}>
              <Mascot size={70} />
              <View style={{ flex: 1 }}>
                <T weight={700} size={17}>להכיר מישהו חדש?</T>
                <T weight={400} size={14.5} color="#514674">אפשר גם להתחיל בעילום שם</T>
              </View>
              <Icon name="caret-left" weight="bold" size={22} color={C.violet} />
            </Pressable>
          }
        />
      </View>
    </Page>
  );
}

const rules = [
  ['shuffle', 'שיחה עם מישהו חדש', 'נחבר אותך למישהו שזמין לשיחה עכשיו.'],
  ['eye-slash', 'הפרופיל נשאר מוסתר', 'מתחילים בלי שם משתמש או תמונה.'],
  ['handshake', 'הבחירה נשארת אצלך', 'נציג את הפרופילים רק בהסכמת שניכם.'],
];

export function Match({ navigation, route }) {
  const { user } = useApp();
  const compact = useCompactChat();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const back = () => navigation.popTo('inbox');

  async function find() {
    if (loading) return;
    setLoading(true);
    try {
      const chatId = await chat.match(user._id, route.params?.chatId);
      if (!navigation.isFocused()) return;
      if (!chatId) setStatus('empty');
      else navigation.replace('direct', { chatId, hidden: true });
    } catch {
      setStatus('error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Page scroll contentContainerStyle={{ flexGrow: 1 }}>
      <TopBar title="שיחה אנונימית" onBack={back} />
      <View style={[s.inset, { flex: 1 }]}>
        {status ? <>
          <View style={s.noMatch}>
            <Mascot size={176} />
            <Icon name="star-four" weight="fill" color={C.violet} size={20}
              style={{ position: 'absolute', left: 7, top: 21 }} />
            <Icon name="star-four" weight="fill" color="#FA967B" size={19}
              style={{ position: 'absolute', right: 5, bottom: 51 }} />
          </View>
          <T size={27} center weight={800} style={{ lineHeight: 44 }}>{status === 'error' ? 'החיפוש נכשל' : 'כרגע אין מישהו פנוי'}</T>
          <T center weight={400} color={C.grey} size={15.5} style={{ marginTop: 10 }}>
            {status === 'error' ? 'כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.' : 'אפשר לנסות שוב בעוד רגע או לחזור לשיחות.'}
          </T>
        </> : <>
          <Spotlight compact={compact} />
          <T weight={800} color={C.dark} size={28} style={[s.matchTitle, compact && s.smallGap]}>
            קודם שיחה, אחר כך שמות
          </T>
          {rules.map(([icon, title, copy]) => (
            <View key={icon} style={[s.rule, compact && s.smallGap]}>
              <View style={s.tip}><Icon name={icon} color={C.violet} /></View>
              <View style={{ flex: 1 }}>
                <T weight={700} style={{ lineHeight: 25 }}>{title}</T>
                <T weight={400} size={14.5} color={C.grey} style={{ lineHeight: 24 }}>{copy}</T>
              </View>
            </View>
          ))}
        </>}
        <View style={{ flexGrow: 1, minHeight: compact ? 10 : 22 }} />
        <Button label={status ? 'ניסיון נוסף' : 'למצוא שיחה'} loading={loading} onPress={find} />
        <Button label="חזרה לשיחות" kind="quiet" onPress={back}
          style={{ marginTop: status ? 18 : 6, height: 44, marginBottom: status ? 51 : compact ? 4 : 17 }} />
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  background: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  inset: { paddingHorizontal: 18 },
  title: { marginTop: 4, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pen: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.light, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row-reverse', backgroundColor: C.neutral, borderRadius: 16, marginTop: 13,
    paddingHorizontal: 15, height: 46, alignItems: 'center', gap: 11 },
  spotlight: { height: 134, alignItems: 'center', justifyContent: 'center', borderRadius: 24, overflow: 'hidden',
    marginTop: 16, marginBottom: 14, backgroundColor: C.violet },
  orbit: { position: 'absolute', borderWidth: 1, borderColor: C.white },
  bannerCopy: { position: 'absolute', top: 14, right: 20, alignItems: 'flex-end' },
  start: { flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white,
    width: 129, height: 36, borderRadius: 18, marginTop: 11 },
  row: { flexDirection: 'row-reverse', gap: 13, alignItems: 'center', height: 86, paddingBottom: 3 },
  copy: { flex: 1 },
  badge: { backgroundColor: C.violet, minWidth: 21, height: 21, paddingHorizontal: 4, marginTop: 5,
    borderRadius: 11, justifyContent: 'center' },
  divider: { position: 'absolute', left: 0, right: 68, bottom: 0, backgroundColor: C.border, height: 1 },
  input: { flex: 1, height: 50, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', color: C.dark, padding: 0 },
  suggestion: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, minHeight: 84, marginTop: 51,
    backgroundColor: C.light, borderRadius: 22, paddingRight: 6, paddingLeft: 15 },
  matchArt: { height: 252, borderRadius: 32, marginTop: 19, marginBottom: 28 },
  bubbles: { position: 'absolute', left: 20, top: -8, width: 314, height: 200 },
  smallArt: { height: 220, marginTop: 10, marginBottom: 14 },
  smallGap: { marginBottom: 12 },
  matchTitle: { lineHeight: 45, letterSpacing: -0.5, marginBottom: 20 },
  rule: { flexDirection: 'row-reverse', alignItems: 'center', minHeight: 49, gap: 14, marginBottom: 20 },
  tip: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.light, justifyContent: 'center', alignItems: 'center' },
  noMatch: { marginTop: 90, marginBottom: 34, alignSelf: 'center', backgroundColor: C.light,
    width: 222, height: 222, borderRadius: 111, justifyContent: 'center', alignItems: 'center' },
});
