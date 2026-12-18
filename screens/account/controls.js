import React, { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Avatar, Button, C, Field, Icon, T, useCompactLayout } from '../../components/ui';
import { DEMO } from '../../config';

export const cleanEmail = value => value.trim().toLowerCase();
export const validEmail = value => value.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
export const duplicateMessage = 'This email or username is already in use.';
export const saveFailure = 'Couldn’t save your changes. Please try again.';
export const phoneDigits = value => String(value ?? '').replace(/\D/g, '');
const displayPhone = value => phoneDigits(value).replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3');

export function passwordProblem(password, confirm) {
  if (!password.trim()) return 'Enter a password.';
  if (!DEMO) {
    const chars = Array.from(password);
    if (chars.length < 10) return 'Use at least 10 characters.';
    // bcrypt limits input in bytes, which matters for Hebrew passwords.
    let bytes = 0;
    for (const char of chars) {
      const cp = char.codePointAt(0);
      bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    }
    if (bytes > 72) return 'Your password is too long. Use fewer characters.';
  }
  return password === confirm ? '' : 'Passwords don’t match.';
}

function requestProblem(error) {
  const response = error?.response;
  if (response?.status === 429) return 'Too many attempts. Wait a moment and try again.';
  if (response?.status === 413) return 'This photo is too large. Choose a smaller one.';
  if (response?.status === 415) return 'Unsupported format. Choose another photo.';
  switch (response?.data?.code) {
    case 'INVALID_DETAILS': return 'Check your details. Usernames can contain letters, numbers, periods, hyphens and underscores.';
    case 'MAIL_UNAVAILABLE': return 'Couldn’t email the code. Try again in a moment.';
    case 'INVALID_PASSWORD': return 'Incorrect current password.';
    case 'INVALID_CODE': return 'This code is incorrect or already used. Try a new code.';
    case 'CHALLENGE_EXPIRED': return 'This request expired. Please start again.';
    default: return 'Something went wrong. Try again in a moment.';
  }
}

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action) {
    if (lock.current) return;
    lock.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (error) {
      setError(requestProblem(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <View style={styles.alert} accessibilityLiveRegion="polite">
      <Icon name="warning-circle" size={22} color="#AB214A" weight="fill" />
      <T size={14} color="#992343" style={{ flex: 1 }}>{message}</T>
    </View>
  );
}

export function Star({ x, y, size, color = C.violet }) {
  return (
    <Icon name="star-four" weight="fill" size={size} color={color}
      style={{ position: 'absolute', left: x, top: y }} />
  );
}

export function Footer({ onPress, label, busy, second, onSecond, color, style }) {
  const compact = useCompactLayout();
  return (
    <View style={[styles.footer, style, compact && { paddingTop: 14, paddingBottom: second ? 12 : 22 }]}>
      <Button label={label} onPress={onPress} loading={busy} disabled={busy} />
      {second && <Button kind="quiet" label={second} onPress={onSecond} disabled={busy}
        style={{ marginTop: 12 }} textStyle={color ? { color } : undefined} />}
    </View>
  );
}

export function EmailField({ value, onChangeText, ...props }) {
  return <Field label="Email" icon="envelope-simple" value={value} onChangeText={onChangeText}
    autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address"
    placeholder="name@example.com" {...props} />;
}

export function UserNameField({ value, onChangeText, ...props }) {
  return <Field label="Username" icon="at" value={value} onChangeText={onChangeText}
    autoCapitalize="none" autoCorrect={false} placeholder="dana.raz" maxLength={40} {...props} />;
}

export function PhoneField({ value, onChangeText, ...props }) {
  return <Field label="Phone number" icon="phone" keyboardType="phone-pad" value={displayPhone(value)}
    onChangeText={text => onChangeText(phoneDigits(text).slice(0, 10))}
    autoComplete="tel" placeholder="050-000-0000" {...props} />;
}

export function CurrentPassword({ value, onChangeText, ...props }) {
  return <Field label="Current password" icon="lock-key" value={value} onChangeText={onChangeText}
    autoComplete="current-password" secureTextEntry autoCapitalize="none" autoCorrect={false} {...props} />;
}

export function NewPasswordFields({ password, setPassword, confirm, setConfirm, onSubmit }) {
  return (
    <>
      <Field label="Password" icon="lock-key" value={password} onChangeText={setPassword}
        placeholder={DEMO ? undefined : 'At least 10 characters'}
        autoComplete="new-password" secureTextEntry autoCapitalize="none" autoCorrect={false} />
      <Field label="Confirm password" icon="lock-key" value={confirm} onChangeText={setConfirm}
        autoComplete="new-password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        onSubmitEditing={onSubmit} style={styles.next} />
      {!!password && password === confirm && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 11 }}>
          <Icon name="check-circle" size={20} weight="fill" color="#13775A" />
          <T size={14} color="#13775A">Passwords match</T>
        </View>
      )}
    </>
  );
}

export function Sheet({ onClose, children }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" style={StyleSheet.absoluteFill}
        onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottom, 35) }]}>
        <View style={{ alignSelf: 'center', width: 46, height: 5, borderRadius: 3, backgroundColor: '#D9D9E3' }} />
        {children}
      </View>
    </View>
  );
}

export function PhotoChooser({ src, onClose, onPick }) {
  const { busy, run, error, setError } = useAction();
  const choose = camera => run(async () => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return setError('Allow camera access in Settings to take a photo.');
    }
    const launch = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const result = await launch({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (result.canceled) return;
    const { uri, width } = result.assets[0];
    const context = ImageManipulator.manipulate(uri);
    let picture;
    try {
      if (width > 900) context.resize({ width: 900 });
      picture = await context.renderAsync();
      const file = await picture.saveAsync({ format: SaveFormat.JPEG, compress: 0.88 });
      onPick(file.uri);
    } finally {
      picture?.release();
      context.release();
    }
  });
  return (
    <Sheet onClose={onClose}>
      <T size={23} weight={800} center style={{ marginTop: 15, lineHeight: 38 }}>My profile photo</T>
      <Avatar src={src} size={126} style={{ alignSelf: 'center', marginTop: 16, marginBottom: 32 }} />
      <ErrorNote message={error} />
      <Button label="Choose from library" onPress={() => choose(false)} disabled={busy} loading={busy} />
      <Button label="Take a photo" kind="secondary" onPress={() => choose(true)}
        disabled={busy} style={{ marginTop: 13 }} />
      <Button label="Cancel" kind="quiet" onPress={onClose} style={{ marginTop: 9 }} />
    </Sheet>
  );
}

export const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, flexGrow: 1 },
  next: { marginTop: 18 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  footer: { marginTop: 'auto', paddingTop: 20, paddingBottom: 36 },
  alert: {
    flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 14,
    borderRadius: 14, minHeight: 48, padding: 10, paddingLeft: 16, backgroundColor: '#FFF0F3',
  },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(24,19,41,0.43)' },
  sheet: {
    paddingHorizontal: 18, paddingTop: 12, backgroundColor: C.white,
    borderTopLeftRadius: 33, borderTopRightRadius: 33,
  },
});
