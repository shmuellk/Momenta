import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import QRCode from 'react-native-qrcode-svg';
import { Button, C, Field, Icon, Page, T, TopBar } from '../../components/ui';
import { useApp } from '../../session';
import auth from '../../models/authModel';
import users from '../../models/userModel';
import { CurrentPassword, ErrorNote, Footer, styles as s, useAction } from './controls';

const securityTitle = 'Two-step verification';
const validCode = code => /^\d{6}$/.test(code);
const invalidCode = 'Enter the six digits from your authenticator app.';

function Intro({ title, children, success = false }) {
  return (
    <View style={styles.intro}>
      <View style={[styles.symbol, s.centered, success && { backgroundColor: '#ECF9F2' }]}>
        <Icon name={success ? 'check-circle' : 'lock-key'} color={success ? '#13775A' : C.violet} size={32} />
      </View>
      <T size={27} weight={800} style={styles.heading}>{title}</T>
      <T color={C.grey} weight={400} style={styles.description}>{children}</T>
    </View>
  );
}

function AuthenticatorCode({ code, onChange, submit, busy }) {
  return (
    <Field label="Authenticator code" keyboardType="number-pad"
      autoComplete="one-time-code" value={code} maxLength={8} editable={!busy}
      inputStyle={{ textAlign: 'center', letterSpacing: 6, fontSize: 22 }}
      onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, 6))} onSubmitEditing={submit} />
  );
}

// The two flows that can redeem a recovery code are login and turning MFA off.
function FactorForm({ busy, error, setError, onConfirm, label, children }) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  function change(value) {
    setCode(value);
    setError('');
  }
  const submit = () => {
    const value = code.replace(/[\s-]/g, '').toUpperCase();
    if (!backup && !validCode(value)) return setError(invalidCode);
    if (backup && !/^[0-9A-F]{20}$/.test(value)) return setError('Enter the full backup code.');
    return onConfirm(value);
  };
  return (
    <>
      {children}
      {backup
        ? <Field label="Single-use backup code" autoCorrect={false} autoCapitalize="characters"
            value={code} onChangeText={change} autoComplete="off" editable={!busy}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" onSubmitEditing={submit} />
        : <AuthenticatorCode code={code} onChange={change} submit={submit} busy={busy} />}
      <ErrorNote message={error} />
      <Button kind="quiet" disabled={busy} label={backup ? 'Use your authenticator app' : 'Use a backup code'}
        onPress={() => { change(''); setBackup(!backup); }} />
      <Footer label={label} onPress={submit} busy={busy} />
    </>
  );
}

export function LoginFactor({ challengeId, retry }) {
  const { signIn } = useApp();
  const { busy, error, setError, run } = useAction();
  usePreventRemove(true, () => { if (!busy) retry(); });
  const verify = code => run(async () => {
    try {
      const { user, token } = await users.completeLogin(challengeId, code);
      await signIn(user, token);
    } catch (err) {
      if (err.response?.status === 410) return retry('This request expired. Sign in again with your password.');
      throw err;
    }
  });
  return (
    <Page scroll>
      <TopBar title={securityTitle} back={!busy} onBack={() => retry()} />
      <View style={s.content}>
        <Intro title="One more step">
          Enter the current Momenta code from your authenticator app. If you’ve used it already, wait for the next one.
        </Intro>
        <FactorForm label="Verify and sign in" busy={busy} error={error} setError={setError} onConfirm={verify} />
      </View>
    </Page>
  );
}

function RecoveryCodes({ codes, navigation }) {
  const finish = React.useRef(false);
  usePreventRemove(true, ({ data }) => {
    if (finish.current) return navigation.dispatch(data.action);
    Alert.alert('Saved your backup codes?', 'You won’t see them again after leaving this screen.', [
      { text: 'Back to codes', style: 'cancel' },
      { text: 'I saved them', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  return (
    <Page scroll>
      <TopBar title="Backup codes" />
      <View style={s.content}>
        <Intro title="Two-step verification is on" success>
          Save these codes somewhere safe in case you lose access to your authenticator. They appear only once. Each code works once.
        </Intro>
        <View style={styles.codes}>
          <T center selectable size={16} weight={700} style={{ lineHeight: 36 }}>
            {codes.join('\n')}
          </T>
        </View>
        <Footer label="I saved my codes" onPress={() => { finish.current = true; navigation.goBack(); }} />
      </View>
    </Page>
  );
}

function ConfirmSetup({ setup, onEnabled, onExpired }) {
  const [code, setCode] = useState('');
  const { busy, error, setError, run } = useAction();
  usePreventRemove(busy, () => {});
  const activate = () => run(async () => {
    if (!validCode(code)) return setError(invalidCode);
    try {
      const { recoveryCodes } = await auth.confirm(code);
      await onEnabled(recoveryCodes);
    } catch (err) {
      if (err.response?.status === 410) return onExpired();
      throw err;
    }
  });
  return (
    <Page scroll>
      <TopBar title="Link authenticator" back={!busy} />
      <View style={s.content}>
        <T size={16} color={C.dark} style={styles.description}>
          In your authenticator app, add an account by scanning this QR code or entering the key below.
        </T>
        <View style={styles.pairing}>
          <View style={styles.qr} accessibilityLabel="QR code for your authenticator app">
            <QRCode value={setup.uri} size={148} color={C.ink} backgroundColor={C.white} />
          </View>
          <T selectable center weight={700} size={15} numberOfLines={1} adjustsFontSizeToFit
            style={{ width: '100%' }}>{setup.secret}</T>
        </View>
        <T color={C.grey} size={14} style={{ lineHeight: 22, marginBottom: 18 }}>
          Keep this key and QR code private.
        </T>
        <AuthenticatorCode code={code} onChange={value => { setCode(value); setError(''); }}
          submit={activate} busy={busy} />
        <ErrorNote message={error} />
        <Footer busy={busy} label="Turn on two-step verification" onPress={activate} />
      </View>
    </Page>
  );
}

export function Security({ navigation }) {
  const { user, updateUser } = useApp();
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const { busy, error, setError, run } = useAction();
  const enabled = user.twoFactorEnabled;
  const submit = code => run(async () => {
    if (!password) return setError('Enter your current password.');
    if (enabled) {
      await auth.disable(password, code);
      setPassword('');
      await updateUser({ twoFactorEnabled: false });
      navigation.goBack();
    } else {
      const pairing = await auth.setup(password);
      setPassword('');
      setSetup(pairing);
    }
  });
  const onEnabled = async recoveryCodes => {
    setCodes(recoveryCodes);
    setSetup(null);
    await updateUser({ twoFactorEnabled: true });
  };

  // Keep secrets only in this screen's memory. They never enter route params or storage.
  if (codes) return <RecoveryCodes codes={codes} navigation={navigation} />;
  if (setup) return <ConfirmSetup setup={setup} onEnabled={onEnabled} onExpired={() => {
    setSetup(null);
    setError('This key expired. Confirm your password again, then add a new key in your authenticator app.');
  }} />;
  const passwordField = (
    <CurrentPassword value={password} editable={!busy} onChangeText={value => { setPassword(value); setError(''); }}
      style={enabled && { marginBottom: 18 }} onSubmitEditing={enabled ? undefined : () => submit()} />
  );
  return (
    <Page scroll>
      <TopBar title={securityTitle} back={!busy} />
      <View style={s.content}>
        {enabled ? (
          <>
            <Intro title="Two-step verification is on" success>
              Enter your password and a valid code to turn it off. This will also invalidate your backup codes.
            </Intro>
            <FactorForm label="Turn off two-step verification" busy={busy} error={error} setError={setError} onConfirm={submit}>
              {passwordField}
            </FactorForm>
          </>
        ) : (
          <>
            <Intro title="Protect your account">
              When you sign in, you’ll also enter a code from your authenticator app. Confirm your password to get started.
            </Intro>
            {passwordField}
            <ErrorNote message={error} />
            <Footer label="Set up authenticator" onPress={() => submit()} busy={busy} />
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: 20, marginBottom: 30 },
  symbol: { alignSelf: 'flex-start', width: 66, height: 66, borderRadius: 33, backgroundColor: C.light },
  heading: { marginTop: 18, letterSpacing: -0.5, lineHeight: 39 },
  description: { marginTop: 8, lineHeight: 26 },
  codes: { backgroundColor: C.neutral, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 6 },
  pairing: { backgroundColor: C.neutral, borderRadius: 22, alignItems: 'center', padding: 12, marginVertical: 14, gap: 12 },
  qr: { backgroundColor: C.white, padding: 17, borderRadius: 14 },
});
