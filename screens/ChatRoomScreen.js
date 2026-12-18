import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, FlatList, Keyboard, Pressable, StyleSheet, TextInput, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bubble, ChatOptions, ConversationHeader, displayName, handle, messageDay, Portrait, PrivacyNotice, useCompactChat,
} from '../components/Conversation';
import { Button, C, font, Icon, Page, T, TopBar } from '../components/ui';
import { useApp } from '../session';
import chat from '../models/chatModel';
import { DEMO } from '../config';

function Identity({ thread, compact }) {
  return (
    <View style={[s.identity, compact && { marginTop: 12, marginBottom: 16 }]}>
      <Portrait thread={thread} size={72} />
      <T size={20} weight={700} style={{ marginTop: 7, lineHeight: 30 }} numberOfLines={1}>
        {displayName(thread)}
      </T>
      <T ltr size={13} color={C.grey} numberOfLines={1}>{handle(thread.partner)}</T>
    </View>
  );
}

function Composer({ value, setValue, send, busy }) {
  const [emoji, setEmoji] = useState(false);
  const [typing, setTyping] = useState(false);
  const { bottom } = useSafeAreaInsets();
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return (
    <View style={[s.composer, { paddingBottom: typing ? 8 : Math.max(bottom + 8, 49) }]}>
      {emoji && <View style={s.emoji}>
        {['🙂', '😍', '😂', '🥳', '👍', '❤️'].map(icon => (
          <Pressable key={icon} accessibilityRole="button" hitSlop={5}
            onPress={() => { setValue(text => text + icon); setEmoji(false); }}>
            <T size={25}>{icon}</T>
          </Pressable>
        ))}
      </View>}
      <View style={s.inputRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="שליחה" onPress={send}
          disabled={busy || !value.trim()} style={s.send}>
          <Icon name="paper-plane-tilt" weight="fill" color={C.white} size={25} />
        </Pressable>
        <View style={s.inputGroup}>
          <Pressable accessibilityRole="button" accessibilityLabel="הוספת אימוג׳י" hitSlop={8}
            onPress={() => setEmoji(open => !open)}>
            <Icon name="smiley" color={C.grey} size={25} />
          </Pressable>
          <TextInput multiline accessibilityLabel="כתיבת הודעה" placeholder="כתיבת הודעה…"
            placeholderTextColor={C.grey} style={[s.input, { fontFamily: font(400) }]}
            value={value} onChangeText={setValue} editable={!busy} maxLength={4000}
            onFocus={() => setEmoji(false)} />
        </View>
      </View>
    </View>
  );
}

export default function Direct({ navigation, route }) {
  const { user, setUnread } = useApp();
  const compact = useCompactChat();
  const [thread, setThread] = useState(null);
  const [value, setValue] = useState('');
  const [more, setMore] = useState(false);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const socket = useRef(null);
  const list = useRef(null);
  // Only mark messages delivered while this room is open. Initial history,
  // reconnect snapshots and duplicate socket events should appear at rest.
  const arrivals = useMemo(() => new WeakSet(), []);
  const markArrival = useCallback(message => {
    if (message && AppState.currentState === 'active') arrivals.add(message);
  }, [arrivals]);
  const items = useMemo(() => {
    if (!thread) return [];
    const rows = [];
    let lastDay;
    if (!thread.messages.length) rows.push({ day: 'היום', id: 'today' });
    for (let index = 0; index <= thread.messages.length; index++) {
      if (thread.state !== 'direct' && index === thread.noticeAt) rows.push({ notice: true, id: 'notice' });
      const message = thread.messages[index];
      if (!message) continue;
      const day = messageDay(message);
      if (day !== lastDay) rows.push({ day, id: 'day-' + index });
      lastDay = day;
      rows.push(message);
    }
    return rows;
  }, [thread]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setFailure(false);
    async function load() {
      try {
        const current = await chat.open(user._id, route.params);
        if (!active) return;
        setThread(current);
        setValue(current.draft || '');
        if (DEMO) {
          const rows = await chat.inbox(user._id);
          if (active) setUnread(rows.some(item => item.unread > 0));
          return;
        }
        socket.current = chat.subscribe(user._id, current.id, message => {
          if (!active) return;
          markArrival(message);
          setThread(previous => {
            if (message.id && previous.messages.some(row => row.id === message.id)) return previous;
            return { ...previous, messages: [...previous.messages, message] };
          });
        }, async () => {
          try {
            const updated = await chat.open(user._id, { chatId: current.id, hidden: current.state !== 'direct' });
            if (active) setThread(previous => {
              if (previous.state === 'accepted' && updated.state !== 'accepted') return previous;
              if (updated.state === 'anonymous' && ['waiting', 'declined'].includes(previous.state)) {
                return { ...updated, state: previous.state, noticeAt: previous.noticeAt };
              }
              return updated;
            });
          } catch {
            // A failed refresh must not unmask the other account.
          }
        });
      } catch {
        if (active) setFailure(true);
      }
    }
    load();
    return () => {
      active = false;
      chat.disconnect(socket.current);
      socket.current = null;
    };
  }, [attempt, route.params, user._id, setUnread, markArrival]));

  // The existing backend emits chatRevealed after agreement, but incoming
  // requests are exposed through checkReveal while the recipient is in a room.
  const roomId = thread?.id;
  const state = thread?.state;
  useFocusEffect(useCallback(() => {
    if (DEMO || !roomId || busy || !['anonymous', 'waiting'].includes(state)) return;
    let active = true;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const status = await chat.checkConsent(user._id, roomId);
        if (!active || !status || status === state) return;
        const replacement = status === 'accepted'
          ? await chat.open(user._id, { chatId: roomId, hidden: true }) : null;
        if (active) {
          setAsk(false);
          setThread(old => old.state !== state ? old : replacement || {
            ...old, state: status, noticeAt: old.messages.length,
          });
        }
      } catch {
        // Keep the room private and try again after the connection recovers.
      } finally {
        checking = false;
      }
    }, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [roomId, state, busy, user._id]));

  if (!thread) return (
    <Page>
      <TopBar title="שיחה" />
      {failure
        ? <Button label="טעינת השיחה נכשלה. נסו שוב" kind="quiet" onPress={() => setAttempt(n => n + 1)} />
        : <ActivityIndicator color={C.violet} />}
    </Page>
  );

  function search() {
    setMore(false);
    navigation.replace('match', thread.state === 'direct' ? {} : { chatId: thread.id });
  }

  async function act(action) {
    Keyboard.dismiss();
    if (busy) return;
    if (action === 'ask' || action === 'cancel') {
      setAsk(action === 'ask');
      return;
    }
    setBusy(true);
    try {
      const updated = await chat.reveal(user._id, thread, action, socket.current);
      if (DEMO && updated.messages.length > thread.messages.length) {
        markArrival(updated.messages[updated.messages.length - 1]);
      }
      setThread(current => {
        if (DEMO || current === thread) return updated;
        if (current.state === 'accepted') return current;
        return { ...updated, messages: current.messages };
      });
      setAsk(false);
    } catch {
      Alert.alert('לא הצלחנו לעדכן את הבקשה', 'כדאי לנסות שוב בעוד רגע.');
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const updated = await chat.send(user._id, thread.id, text, socket.current);
      if (updated) {
        markArrival(updated.messages[updated.messages.length - 1]);
        setThread(updated);
      }
      setValue('');
    } catch {
      Alert.alert('ההודעה לא נשלחה', 'כדאי לבדוק את החיבור ולנסות שוב.');
    } finally {
      setBusy(false);
    }
  }

  const end = () => list.current?.scrollToEnd({ animated: false });

  return (
    <Page bottom={false}>
      <ConversationHeader thread={thread} compact={compact} back={() => navigation.goBack()}
        more={() => { Keyboard.dismiss(); setMore(true); }} />
      <View style={s.room}>
        <FlatList ref={list} data={items} keyExtractor={(item, index) => String(item.id ?? index)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[s.messages, compact && { paddingTop: 7 }]}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          onContentSizeChange={end} onLayout={end}
          ListHeaderComponent={thread.state === 'direct' ? <Identity thread={thread} compact={compact} /> : null}
          renderItem={({ item }) => {
            if (item.day) return <T center color={C.grey} size={13}
              style={[s.date, compact && { marginBottom: 8 }]}>{item.day}</T>;
            if (!item.notice) return <Bubble item={item} compact={compact} arrivals={arrivals} />;
            return <PrivacyNotice thread={ask && state === 'anonymous' ? { ...thread, state: 'ask' } : thread}
              user={user} busy={busy} act={act} search={search} />;
          }}
        />
        <Composer value={value} setValue={setValue} send={send} busy={busy} />
      </View>
      <ChatOptions title={displayName(thread)} visible={more} close={() => setMore(false)}
        search={search} inbox={() => { setMore(false); navigation.popTo('inbox'); }} />
    </Page>
  );
}

const s = StyleSheet.create({
  room: { flex: 1, backgroundColor: '#F8F8FC' },
  messages: { paddingHorizontal: 18, paddingTop: 11 },
  identity: { alignItems: 'center', marginTop: 25, marginBottom: 37 },
  date: { lineHeight: 20, marginBottom: 12 },
  composer: { paddingHorizontal: 18, paddingTop: 7 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  send: { backgroundColor: C.violet, width: 49, height: 49, borderRadius: 25,
    alignItems: 'center', justifyContent: 'center' },
  inputGroup: { flex: 1, flexDirection: 'row', minHeight: 49, alignItems: 'center', gap: 12,
    paddingHorizontal: 15, backgroundColor: C.white, borderColor: '#E3E3EE', borderWidth: 1, borderRadius: 25 },
  input: { flex: 1, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', minHeight: 47, maxHeight: 114,
    paddingVertical: 8, textAlignVertical: 'center', includeFontPadding: false, color: C.ink },
  emoji: { flexDirection: 'row', paddingVertical: 12, justifyContent: 'space-around' },
});
