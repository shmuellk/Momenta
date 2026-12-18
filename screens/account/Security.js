import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import QRCode from 'react-native-qrcode-svg';
import { Button, C, Field, Icon, Page, T, TopBar } from '../../components/ui';
import { useApp } from '../../session';
import auth from '../../models/authModel';
import users from '../../models/userModel';
import { CurrentPassword, ErrorNote, Footer, styles as s, useAction } from './controls';

const securityTitle = 'אימות דו־שלבי';
const validCode = code => /^\d{6}$/.test(code);
const invalidCode = 'יש להזין את שש הספרות המוצגות באפליקציית האימות.';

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
    <Field label="קוד מאפליקציית האימות" ltr keyboardType="number-pad"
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
    if (backup && !/^[0-9A-F]{20}$/.test(value)) return setError('יש להזין קוד גיבוי מלא.');
    return onConfirm(value);
  };
  return (
    <>
      {children}
      {backup
        ? <Field label="קוד גיבוי חד־פעמי" ltr autoCorrect={false} autoCapitalize="characters"
            value={code} onChangeText={change} autoComplete="off" editable={!busy}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" onSubmitEditing={submit} />
        : <AuthenticatorCode code={code} onChange={change} submit={submit} busy={busy} />}
      <ErrorNote message={error} />
      <Button kind="quiet" disabled={busy} label={backup ? 'שימוש באפליקציית האימות' : 'שימוש בקוד גיבוי'}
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
      if (err.response?.status === 410) return retry('תוקף הבקשה פג. יש להיכנס מחדש עם הסיסמה.');
      throw err;
    }
  });
  return (
    <Page scroll>
      <TopBar title={securityTitle} back={!busy} onBack={() => retry()} />
      <View style={s.content}>
        <Intro title="עוד שלב אחד לכניסה">
          יש להזין את הקוד שמופיע כעת עבור Momenta באפליקציית האימות. אם הקוד כבר נוצל, יש להמתין לקוד הבא.
        </Intro>
        <FactorForm label="אימות וכניסה" busy={busy} error={error} setError={setError} onConfirm={verify} />
      </View>
    </Page>
  );
}

function RecoveryCodes({ codes, navigation }) {
  const finish = React.useRef(false);
  usePreventRemove(true, ({ data }) => {
    if (finish.current) return navigation.dispatch(data.action);
    Alert.alert('קודי הגיבוי נשמרו?', 'לאחר היציאה מהמסך לא ניתן להציג אותם שוב.', [
      { text: 'חזרה לקודים', style: 'cancel' },
      { text: 'שמרתי, אפשר לצאת', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  return (
    <Page scroll>
      <TopBar title="קודי גיבוי" />
      <View style={s.content}>
        <Intro title="האימות הדו־שלבי פעיל" success>
          הקודים מוצגים פעם אחת בלבד. יש לשמור אותם במקום בטוח למקרה שלא תהיה גישה לאפליקציית האימות. כל קוד מתאים לשימוש אחד.
        </Intro>
        <View style={styles.codes}>
          <T ltr center selectable size={16} weight={700} style={{ lineHeight: 36 }}>
            {codes.join('\n')}
          </T>
        </View>
        <Footer label="שמרתי את הקודים" onPress={() => { finish.current = true; navigation.goBack(); }} />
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
      <TopBar title="חיבור אפליקציית אימות" back={!busy} />
      <View style={s.content}>
        <T size={16} color={C.dark} style={styles.description}>
          באפליקציית האימות מוסיפים חשבון באמצעות סריקת הקוד או הזנה ידנית של המפתח הבא.
        </T>
        <View style={styles.pairing}>
          <View style={styles.qr} accessibilityLabel="קוד QR לחיבור אפליקציית האימות">
            <QRCode value={setup.uri} size={148} color={C.ink} backgroundColor={C.white} />
          </View>
          <T ltr selectable center weight={700} size={15} numberOfLines={1} adjustsFontSizeToFit
            style={{ width: '100%' }}>{setup.secret}</T>
        </View>
        <T color={C.grey} size={14} style={{ lineHeight: 22, marginBottom: 18 }}>
          המפתח אישי. אין לשתף אותו או את קוד הסריקה.
        </T>
        <AuthenticatorCode code={code} onChange={value => { setCode(value); setError(''); }}
          submit={activate} busy={busy} />
        <ErrorNote message={error} />
        <Footer busy={busy} label="הפעלת אימות דו־שלבי" onPress={activate} />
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
    if (!password) return setError('יש להזין את הסיסמה הנוכחית.');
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
    setError('תוקף המפתח פג. יש לאשר שוב את הסיסמה ולהוסיף מפתח חדש באפליקציית האימות.');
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
            <Intro title="האימות הדו־שלבי פעיל" success>
              כדי לכבות את האימות יש להזין את הסיסמה ואת הקוד העדכני. הכיבוי יבטל גם את קודי הגיבוי.
            </Intro>
            <FactorForm label="כיבוי אימות דו־שלבי" busy={busy} error={error} setError={setError} onConfirm={submit}>
              {passwordField}
            </FactorForm>
          </>
        ) : (
          <>
            <Intro title="הגנה נוספת לחשבון">
              אחרי הזנת הסיסמה בכניסה נבקש גם קוד מאפליקציית אימות. כדי להתחיל, יש לאשר את סיסמת החשבון.
            </Intro>
            {passwordField}
            <ErrorNote message={error} />
            <Footer label="המשך לחיבור אפליקציית אימות" onPress={() => submit()} busy={busy} />
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: 20, marginBottom: 30 },
  symbol: { alignSelf: 'flex-end', width: 66, height: 66, borderRadius: 33, backgroundColor: C.light },
  heading: { marginTop: 18, letterSpacing: -0.5, lineHeight: 39 },
  description: { marginTop: 8, lineHeight: 26 },
  codes: { backgroundColor: C.neutral, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 6 },
  pairing: { backgroundColor: C.neutral, borderRadius: 22, alignItems: 'center', padding: 12, marginVertical: 14, gap: 12 },
  qr: { backgroundColor: C.white, padding: 17, borderRadius: 14 },
});
