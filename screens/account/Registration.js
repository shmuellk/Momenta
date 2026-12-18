import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Enter, MotionArt, useMotionEnabled } from '../../components/motion';
import { Avatar, Button, C, Field, Icon, Mascot, Page, Photo, T, TopBar, useCompactLayout } from '../../components/ui';
import { useApp } from '../../session';
import { DEMO } from '../../config';
import authModel from '../../models/authModel';
import userModel from '../../models/userModel';
import { demoCode, demoLogin, suggestedLogin } from '../../models/demoAccounts';
import {
  cleanEmail, duplicateMessage, EmailField, ErrorNote, Footer, NewPasswordFields,
  passwordProblem, PhoneField, PhotoChooser, Star, styles as s, useAction, UserNameField, validEmail,
} from './controls';
import { LoginFactor } from './Security';

const Registration = createContext(null);
// The API and existing accounts store these exact values.
const genderOptions = [['נקבה', 'Female'], ['זכר', 'Male']];
const initialDraft = {
  name: '', userName: '', phone: '', email: '', password: '',
  profileImage: DEMO ? 32 : null, gender: DEMO ? 'נקבה' : '',
};

// Only mounted for the signed-out stack. No credentials in route params or storage.
export function RegistrationProvider({ children }) {
  const [draft, setDraft] = useState(initialDraft);
  const set = (key, value) => setDraft(prev => ({ ...prev, [key]: value }));
  return <Registration.Provider value={{ draft, setDraft, set }}>{children}</Registration.Provider>;
}

function WelcomeCollage({ compact }) {
  const { width } = useWindowDimensions();
  const maxWidth = compact ? 334 : 385;
  const scale = Math.min(maxWidth, width - 36) / 354;
  return (
    <View style={[styles.collage, { maxWidth }]}>
      <Enter style={styles.sunset} duration={560} fromAngle={3} fromY={20} fromScale={0.93}>
        <Photo src={20} fadeDuration={0} style={styles.heroPhoto} />
      </Enter>
      <Enter style={styles.portrait} delay={90} duration={490} fromAngle={-5} fromY={15} fromScale={0.9}>
        <Photo src={30} fadeDuration={0} style={styles.heroPhoto} />
      </Enter>
      <Enter style={styles.tile} delay={165} duration={500} fromScale={0.82} fromAngle={2}>
        <Photo src="feature" style={{ position: 'absolute', width: '100%', height: '100%' }} />
        {[0.85, 1.09, 1.36].map(scale => (
          <View key={scale} style={[styles.orbit, {
            width: scale * 100 + '%', left: (1 - scale) * 50 + '%', top: (1 - scale * 134 / 145) * 50 + '%',
          }]} />
        ))}
        <Star x="16%" y="16%" size={14} color={C.white} />
        <Star x="76%" y="23%" size={8} color={C.white} />
        <Star x="66%" y="77%" size={13} color="#FFDAA6" />
        <Star x="12%" y="68%" size={7} color={C.white} />
        <Mascot name="lilac" size={82 * scale} style={{ position: 'absolute', top: '23%', left: 1 }} />
        <Mascot name="peach" size={75 * scale} style={{ position: 'absolute', top: '22%', right: 3 }} />
        <MotionArt name="welcome" loop style={styles.starlight} />
      </Enter>
      <Enter style={[s.row, styles.bubble]} delay={340} duration={440} fromScale={0.74} fromY={9} fromAngle={-3}>
        <Avatar src={32} size={33} />
        <T weight={700} color={C.dark}>Beach day?</T>
      </Enter>
    </View>
  );
}

export function Welcome({ navigation }) {
  const compact = useCompactLayout();
  const { setDraft } = useContext(Registration);
  useFocusEffect(useCallback(() => { setDraft(initialDraft); }, [setDraft]));
  return (
    <Page scroll contentContainerStyle={s.content}>
      <View style={[s.row, styles.brand, compact && { marginTop: 10, marginBottom: 18 }]}>
        <Photo src="logo" style={{ width: 40, height: 36 }} resizeMode="contain" />
        <T weight={800} size={28} color={C.dark} style={{ letterSpacing: -1.3 }}>Momenta</T>
      </View>
      <WelcomeCollage compact={compact} />
      <View style={{ marginTop: compact ? 24 : 31, marginHorizontal: -6 }}>
        <T center weight={800} size={32} numberOfLines={1} adjustsFontSizeToFit style={styles.headline}>Share a moment.</T>
        <T center weight={800} size={32} numberOfLines={1} adjustsFontSizeToFit color={C.violet} style={styles.headline}>Start a conversation.</T>
      </View>
      <T center weight={400} color={C.grey} style={{ lineHeight: 25, marginTop: compact ? 14 : 20 }}>
        Post a photo or chat anonymously.{`\n`}Share profiles when you both agree.
      </T>
      <View style={[s.footer, compact ? { paddingTop: 14, paddingBottom: 12 } : { paddingBottom: 34 }]}>
        <Button label="Create account" onPress={() => navigation.navigate('identity')} />
        <Button label="I already have an account" kind="secondary" style={{ marginTop: 13 }}
          onPress={() => navigation.navigate('login')} />
      </View>
    </Page>
  );
}

function LoginArt({ compact }) {
  return (
    <View style={{ width: 206, height: 122, alignSelf: 'center', marginTop: compact ? 8 : 22 }}>
      <View style={styles.glow} />
      <Star x={6} y={39} size={19} />
      <Star x={55} y={6} size={11} color="#966EFF" />
      <Star x={172} y={13} size={14} color="#FA967B" />
      <Star x={184} y={94} size={10} />
      <Mascot size={101} style={{ position: 'absolute', left: 21, top: 9 }} />
      <Mascot name="peach" size={91} style={{ position: 'absolute', left: 94, top: 15 }} />
    </View>
  );
}

export function Login({ navigation, route }) {
  const { signIn } = useApp();
  const [email, setEmail] = useState(route.params?.email ?? (DEMO ? demoLogin.email : ''));
  const [password, setPassword] = useState(DEMO ? demoLogin.password : '');
  const [challengeId, setChallengeId] = useState(null);
  const { error, setError, busy, run } = useAction();
  const tight = useCompactLayout() && !!error;
  useEffect(() => {
    if (!DEMO) return;
    let active = true;
    suggestedLogin().then(sample => {
      if (!active) return;
      setEmail(value => value === demoLogin.email ? sample.email : value);
      setPassword(value => value === demoLogin.password ? sample.password : value);
    }).catch(() => setError('Couldn’t load the demo account.'));
    return () => { active = false; };
  }, [setError]);
  const invalid = 'Incorrect email or password. Try again.';
  const login = () => run(async () => {
    if (!validEmail(cleanEmail(email)) || !password) return setError(invalid);
    const result = await userModel.login({ email: cleanEmail(email), password });
    if (!result) return setError(invalid);
    if (result.challengeId) {
      setPassword('');
      setChallengeId(result.challengeId);
      return;
    }
    await signIn(result.user, result.token);
  });

  if (challengeId) {
    return <LoginFactor challengeId={challengeId}
      retry={(message = '') => { setChallengeId(null); setError(message); }} />;
  }

  return (
    <Page scroll>
      <TopBar title="Sign in" />
      <View style={s.content}>
        <LoginArt compact={tight} />
        <T center weight={800} size={32} style={{ lineHeight: 47, marginTop: tight ? 4 : 11, letterSpacing: -0.6 }}>Welcome back</T>
        <T center weight={400} color={C.grey} style={{ marginTop: 6, lineHeight: 26 }}>Ready to pick up where you left off?</T>
        <EmailField value={email} onChangeText={v => { setError(''); setEmail(v); }} style={{ marginTop: tight ? 16 : 34 }} />
        <Field label="Password" icon="lock-key" error={error === invalid} style={s.next}
          secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="password"
          value={password} onChangeText={v => { setError(''); setPassword(v); }} onSubmitEditing={login} />
        <ErrorNote message={error} />
        <Footer label={error === invalid ? 'Edit sign-in details' : 'Sign in'} busy={busy}
          onPress={error === invalid ? () => setError('') : login}
          second="New here? Create an account" onSecond={() => navigation.navigate('identity')} />
      </View>
    </Page>
  );
}

function Step({ n, title, description, mascot, children }) {
  return (
    <Page scroll>
      <TopBar title="Create account" />
      <View style={s.content}>
        <View style={[s.row, { gap: 10, marginTop: 7 }]}>
          {[1, 2, 3, 4].map(i => <View key={i} style={{
            flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= n ? C.violet : '#EAE9F2',
          }} />)}
        </View>
        <T size={14} weight={600} color={C.violet} style={{ marginTop: 9, lineHeight: 22 }}>Step {n} of 4</T>
        <View style={{ marginTop: 14 }}>
          {!!mascot && <>
            <Mascot name={mascot} size={61} style={{ position: 'absolute', left: -1, top: -18 }} />
            <Star x={52} y={-8} size={12} />
          </>}
          <T size={30} weight={800} numberOfLines={1} adjustsFontSizeToFit
            style={{ letterSpacing: -0.6, lineHeight: 45, marginLeft: mascot ? 65 : 0 }}>{title}</T>
        </View>
        <T color={C.grey} weight={400} style={{ marginTop: 4, lineHeight: 26 }}>{description}</T>
        {children}
      </View>
    </Page>
  );
}

export function Identity({ navigation }) {
  const { draft, set, setDraft } = useContext(Registration);
  const [error, setError] = useState('');
  const next = () => {
    const name = draft.name.trim();
    const userName = draft.userName.trim().replace(/^@/, '');
    if (!name || !userName) return setError('Enter your full name and username.');
    if (draft.phone.length !== 10) return setError('Enter a 10-digit phone number.');
    setError('');
    setDraft({ ...draft, name, userName });
    navigation.navigate('avatar');
  };
  return (
    <Step n={1} title="Nice to meet you" description="Start with your name and contact details." mascot="violet">
      <Field label="Full name" icon="user" placeholder="Dana Raz" style={{ marginTop: 34 }}
        value={draft.name} onChangeText={v => set('name', v)} maxLength={80} autoComplete="name" />
      <UserNameField value={draft.userName} onChangeText={v => set('userName', v)} style={s.next} />
      <PhoneField value={draft.phone} onChangeText={v => set('phone', v)} style={s.next} onSubmitEditing={next} />
      <ErrorNote message={error} />
      <Footer label="Continue to profile" onPress={next} second="I already have an account"
        onSecond={() => navigation.replace('login')} style={{ paddingBottom: 22 }} />
    </Step>
  );
}

export function AvatarSetup({ navigation }) {
  const motion = useMotionEnabled();
  const compact = useCompactLayout();
  const { draft, set } = useContext(Registration);
  const [chooser, setChooser] = useState(false);
  const [error, setError] = useState('');
  const next = () => {
    if (!draft.profileImage) return setError('Choose a profile photo.');
    if (!draft.gender) return setError('Select a gender.');
    setError('');
    navigation.navigate('credentials');
  };
  return (
    <Step n={2} title="Your profile" description="Choose a photo people will recognize.">
      <Pressable accessibilityRole="button" accessibilityLabel="Choose a photo" onPress={() => setChooser(true)}
        style={{ width: 194, height: 156, alignSelf: 'center', marginTop: 21 }}>
        <View style={styles.avatarRing}>
          <Avatar src={draft.profileImage} size={134} />
        </View>
        <Star x={10} y={41} size={16} />
        <Star x={166} y={22} size={19} color="#FFA992" />
        <Star x={183} y={46} size={8} />
        <View style={[s.centered, styles.camera]}><Icon name="camera" weight="fill" size={22} color={C.white} /></View>
      </Pressable>
      <Modal transparent animationType={motion ? 'fade' : 'none'} visible={chooser} onRequestClose={() => setChooser(false)}>
        <PhotoChooser src={draft.profileImage} onClose={() => setChooser(false)}
          onPick={uri => { set('profileImage', uri); setChooser(false); }} />
      </Modal>
      <T weight={600} size={15} style={{ marginTop: 24, lineHeight: 25 }}>Gender</T>
      <View style={[s.row, { marginTop: 9, gap: 12 }]}>
        {genderOptions.map(([value, label]) => {
          const chosen = draft.gender === value;
          return (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: chosen }}
              style={[s.row, styles.option, chosen && styles.active]} onPress={() => set('gender', value)}>
              <T weight={chosen ? 700 : 500} color={chosen ? C.violet : C.ink}>{label}</T>
              {chosen ? <Icon name="check-circle" weight="fill" color={C.violet} /> : <View style={styles.radio} />}
            </Pressable>
          );
        })}
      </View>
      <View style={[s.row, styles.note, compact && { marginTop: 20 }]}>
        <Mascot size={56} />
        <View style={{ flex: 1 }}>
          <T size={14.5} color={C.dark}>Your name and photo stay hidden</T>
          <T size={14.5} weight={400} color={C.grey}>until you both agree to share.</T>
        </View>
      </View>
      <ErrorNote message={error} />
      <Footer label="Continue to sign-in details" onPress={next} style={{ paddingBottom: 88 }} />
    </Step>
  );
}

export function Credentials({ navigation }) {
  const { draft, set } = useContext(Registration);
  const [confirm, setConfirm] = useState('');
  const { busy, error, setError, run } = useAction();
  const register = () => run(async () => {
    const email = cleanEmail(draft.email);
    if (!validEmail(email)) return setError('Enter a valid email address.');
    const problem = passwordProblem(draft.password, confirm);
    if (problem) return setError(problem);
    set('email', email);
    const result = await authModel.register({ ...draft, email });
    if (!result.ok) return setError(result.duplicate ? duplicateMessage : 'Couldn’t send the code. Please try again.');
    navigation.navigate('verify');
  });
  return (
    <Step n={3} title="Sign-in details" description={DEMO ? 'Use fictional details for this demo.' : 'We’ll email your verification code here.'} mascot="peach">
      <EmailField value={draft.email} onChangeText={v => set('email', v)} style={{ marginTop: 34, marginBottom: 18 }} />
      <NewPasswordFields password={draft.password} setPassword={v => set('password', v)}
        confirm={confirm} setConfirm={setConfirm} onSubmit={register} />
      <ErrorNote message={error} />
      <Footer label="Send verification code" onPress={register} busy={busy} style={{ paddingBottom: 88 }} />
    </Step>
  );
}

const pinLength = DEMO ? demoCode.length : 6;
const cooldown = DEMO ? 48 : 60;

function CodeEntry({ code, setCode, onSubmit }) {
  return (
    <View style={[styles.pin, !DEMO && { marginHorizontal: 0, height: 64 }]}>
      <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
        style={{ flex: 1, flexDirection: 'row', gap: DEMO ? 14 : 8 }}>
        {Array.from({ length: pinLength }, (_, i) => (
          <View key={i} style={[s.centered, styles.cell, !DEMO && { borderRadius: 14 },
            Math.min(code.length, pinLength - 1) === i && styles.focused]}>
            <T size={DEMO ? 32 : 26} weight={700} color={C.dark}>{code[i] || ''}</T>
          </View>
        ))}
      </View>
      <TextInput accessibilityLabel="Verification code" keyboardType="number-pad" autoComplete="one-time-code"
        maxLength={pinLength} value={code} onChangeText={v => setCode(v.replace(/\D/g, ''))} caretHidden
        style={[StyleSheet.absoluteFill, { color: 'transparent' }]} onSubmitEditing={onSubmit} />
    </View>
  );
}

export function Verify({ navigation }) {
  const { signIn } = useApp();
  const { draft, setDraft } = useContext(Registration);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(cooldown);
  const { busy, run, error, setError } = useAction();
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const resend = () => run(async () => {
    await authModel.resend(draft);
    setSeconds(cooldown);
    setCode('');
  });
  const verify = () => run(async () => {
    if (code.length !== pinLength) return setError(DEMO ? 'Enter all four digits.' : 'Enter all six digits.');
    const result = await authModel.verify(draft, code);
    if (result.expired) return setError('Your code expired or you ran out of attempts. Go back and request a new code.');
    if (!result.ok) return setError(result.duplicate ? duplicateMessage : 'This code is invalid or expired. Try again.');
    setDraft(initialDraft);
    if (result.data.user) return signIn(result.data.user, result.data.token);
    navigation.reset({ index: 1, routes: [{ name: 'welcome' }, { name: 'login', params: { email: draft.email } }] });
  });

  return (
    <Step n={4} title="Enter your code" description={DEMO ? `Use ${demoCode} for this demo. No email will be sent.` : 'Check your email for a six-digit code. It expires in five minutes.'}>
      <View style={[s.row, styles.address]}>
        <View style={[s.centered, styles.iconDisc]}><Icon name="envelope-simple" color={C.violet} /></View>
        <T size={15} weight={700} color={C.dark} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
          style={{ flex: 1, marginHorizontal: 13, textAlign: 'left' }}>{draft.email}</T>
        <Button label="Edit" kind="quiet" onPress={navigation.goBack} style={{ width: 60 }} />
      </View>
      <CodeEntry code={code} setCode={value => { setError(''); setCode(value); }} onSubmit={verify} />
      {seconds > 0
        ? <T center weight={400} size={15} color={C.grey} style={{ marginTop: 24 }}>Resend code in {seconds}s</T>
        : <Button label="Resend code" kind="quiet" onPress={resend} disabled={busy} style={{ marginTop: 10 }} />}
      <ErrorNote message={error} />
      <Footer label="Verify and sign in" busy={busy} onPress={verify} style={{ paddingBottom: 88 }} />
    </Step>
  );
}

const styles = StyleSheet.create({
  brand: { marginTop: 18, gap: 9, justifyContent: 'center', height: 45, marginBottom: 25 },
  collage: { alignSelf: 'center', width: '100%', aspectRatio: 354 / 299 },
  sunset: { position: 'absolute', right: 0, width: '59.32%', height: '100%' },
  portrait: { width: '37.85%', height: '48.16%' },
  heroPhoto: { width: '100%', height: '100%', borderRadius: 26 },
  starlight: { position: 'absolute', width: '100%', height: '100%' },
  tile: { position: 'absolute', bottom: 0, width: '37.85%', height: '48.5%', borderRadius: 26, overflow: 'hidden' },
  orbit: { position: 'absolute', aspectRatio: 1, borderRadius: 120, borderColor: C.white, borderWidth: 1, opacity: 0.16 },
  bubble: {
    position: 'absolute', top: '31.1%', left: '25.7%', height: 45, minWidth: 147, paddingHorizontal: 5,
    borderRadius: 23, borderWidth: 1, borderColor: '#F4EDE6', backgroundColor: C.white, gap: 10,
  },
  headline: { letterSpacing: -1, lineHeight: 43 },
  glow: { position: 'absolute', left: 12, top: 13, width: 180, height: 96, borderRadius: 48, backgroundColor: '#F6F4FF' },
  avatarRing: {
    alignSelf: 'center', width: 152, height: 152, padding: 4, borderRadius: 76, backgroundColor: C.white,
    borderColor: C.light, borderWidth: 5,
  },
  camera: {
    position: 'absolute', top: 104, left: 24, width: 48, height: 48, borderRadius: 24,
    backgroundColor: C.violet, borderColor: C.white, borderWidth: 4,
  },
  option: {
    flex: 1, justifyContent: 'space-between', height: 53, paddingHorizontal: 15, borderRadius: 16,
    borderColor: '#E2E1ED', borderWidth: 1,
  },
  active: { backgroundColor: C.light, borderColor: C.violet, borderWidth: 1.5 },
  radio: { width: 18, height: 18, marginLeft: 2, borderColor: '#ACABBD', borderWidth: 1.5, borderRadius: 9 },
  note: { marginTop: 33, borderRadius: 19, padding: 10, minHeight: 78, gap: 7, backgroundColor: C.neutral },
  address: { marginTop: 20, height: 70, borderRadius: 18, paddingLeft: 16, backgroundColor: C.neutral },
  iconDisc: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.light },
  pin: { marginTop: 46, marginHorizontal: 14, height: 85, flexDirection: 'row' },
  cell: { flex: 1, borderRadius: 19, borderColor: '#DAD8E8', borderWidth: 1 },
  focused: { backgroundColor: '#F8F6FF', borderColor: C.violet, borderWidth: 2 },
});
