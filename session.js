import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { setToken, onExpired } from './api';
import { DEMO } from './config';
import demoChats from './models/demoChats';
import userModel from './models/userModel';

const AppContext = createContext(null);
const SESSION_KEY = 'momenta:demo:session:v1';

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [unread, setUnread] = useState(DEMO);
  const [ready, setReady] = useState(!DEMO);

  useEffect(() => {
    if (!DEMO) return;
    let mounted = true;
    // Persist only a reference to a local account. Live auth stays in memory.
    AsyncStorage.getItem(SESSION_KEY)
      .then(id => id && userModel.getUser(id))
      .then(account => { if (mounted && account?._id) setUser(account); })
      .catch(() => { /* A missing demo account can sign in again. */ })
      .finally(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!DEMO || !user?._id) return;
    let active = true;
    demoChats.inbox(user._id).then(threads => {
      if (active) setUnread(threads.some(thread => thread.unread > 0));
    }).catch(() => { if (active) setUnread(false); });
    return () => { active = false; };
  }, [user?._id]);

  useEffect(() => onExpired(() => {
    setUser(null);
    setUnread(false);
  }), []);

  const signIn = useCallback(async (account, token) => {
    if (!account?._id) throw new Error('Missing account ID');
    if (DEMO) await AsyncStorage.setItem(SESSION_KEY, String(account._id));
    else {
      if (!token) throw new Error('Missing server session');
      setToken(token);
    }
    setUnread(DEMO);
    setUser(account);
  }, []);
  const updateUser = useCallback(async patch => {
    setUser(current => current && { ...current, ...patch });
  }, []);
  const signOut = useCallback(async () => {
    if (DEMO) await AsyncStorage.removeItem(SESSION_KEY);
    else {
      try { await api.post('/auth/logout', {}, { timeout: 5000 }); }
      catch { /* Losing connectivity must not block local sign-out. */ }
      finally { setToken(null); }
    }
    setUser(null);
    setUnread(false);
  }, []);
  const state = useMemo(() => ({
    user, signIn, signOut, updateUser, unread, setUnread, ready,
  }), [user, signIn, signOut, updateUser, unread, ready]);

  return <AppContext.Provider value={state}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
