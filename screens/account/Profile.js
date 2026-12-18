import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Avatar, Button, C, Icon, Page, Photo, T, TopBar, useCompactLayout } from '../../components/ui';
import { useApp } from '../../session';
import { DEMO } from '../../config';
import { getProfilePosts } from '../../models/postModel';
import userModel from '../../models/userModel';
import {
  cleanEmail, CurrentPassword, duplicateMessage, EmailField, ErrorNote, Footer, NewPasswordFields,
  passwordProblem, phoneDigits,
  PhoneField, PhotoChooser, saveFailure, Sheet, Star, styles as s, useAction, UserNameField, validEmail,
} from './controls';

function ProfileCard({ user, openPicture, compact }) {
  return (
    <View style={[styles.hero, compact && { height: 206 }]}>
      <Photo src="consent" style={styles.fullPhoto} />
      <View style={{ width: 354, height: 135, alignItems: 'center' }}>
        <Star x={82} y={61} size={23} color="#9B78F8" />
        <Star x={247} y={33} size={18} color="#F18F7C" />
        <Star x={261} y={85} size={9} color="#936DFF" />
        <Star x={104} y={29} size={8} color="#F18F7C" />
        <Pressable accessibilityRole="button" accessibilityLabel="Change photo"
          style={styles.avatarRing} onPress={openPicture}>
          <Avatar src={user.profileImage} size={106} />
          <View style={[s.centered, styles.camera]}><Icon name="camera" weight="fill" size={19} color={C.white} /></View>
        </Pressable>
      </View>
      <T center size={25} weight={800} style={{ lineHeight: 36, maxWidth: '92%' }} numberOfLines={1}>{user.name}</T>
      <T center size={15} weight={600} color={C.grey} style={{ lineHeight: 24, marginTop: 2 }} numberOfLines={1}>
        @{user.userName}
      </T>
    </View>
  );
}

const mosaic = [
  [120, 0, 234, 198], [0, 0, 112, 95], [0, 103, 112, 95],
  [0, 206, 112, 95], [120, 206, 113, 95], [241, 206, 113, 95],
];

function Gallery({ posts, navigation }) {
  if (!posts) return <ActivityIndicator color={C.violet} style={{ marginTop: 60 }} />;
  if (posts.length === 0) {
    return (
      <Pressable accessibilityRole="button" style={[s.centered, styles.empty]} onPress={() => navigation.navigate('empty')}>
        <Icon name="images" size={52} color={C.violet} />
        <T size={20} weight={700} style={{ marginTop: 15 }}>No moments yet</T>
        <T color={C.violet} weight={600} style={{ marginTop: 6 }}>Your first moment</T>
      </Pressable>
    );
  }
  const height = posts.length <= 3 ? 198 : 301 + Math.ceil((posts.length - 6) / 3) * 103;
  return (
    <View style={{ aspectRatio: 354 / height, borderRadius: 23, overflow: 'hidden' }}>
      {posts.map((post, i) => {
        const [x, y, w, h] = posts.length < 3
          ? [i * 181, 0, posts.length === 1 ? 354 : 173, 198]
          : (mosaic[i] || [i % 3 * 120, 309 + Math.floor((i - 6) / 3) * 103, 113, 95]);
        return (
          <Pressable key={post._id} accessibilityRole="button" accessibilityLabel={post.text || 'Open moment'}
            onPress={() => navigation.navigate('published', { post })}
            style={{
              position: 'absolute', left: x / 354 * 100 + '%', top: y / height * 100 + '%',
              width: w / 354 * 100 + '%', height: h / height * 100 + '%',
            }}>
            <Photo src={post.image} style={{ width: '100%', height: '100%', borderRadius: i ? 15 : 17 }} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function Profile({ navigation }) {
  const compact = useCompactLayout();
  const { user } = useApp();
  const [posts, setPosts] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    getProfilePosts(user)
      .then(list => { if (active) setPosts(list); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [user, retry]));
  return (
    <Page scroll contentContainerStyle={[s.content, { paddingBottom: compact ? 8 : 20 }]}>
      <View style={[s.row, styles.top, compact && { marginBottom: 10 }]}>
        <T size={31} weight={800} style={{ letterSpacing: -0.6 }}>My profile</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" style={[s.centered, styles.gear]}
          onPress={() => navigation.navigate('edit')}>
          <Icon name="gear-six" size={26} color={C.violet} />
        </Pressable>
      </View>
      <ProfileCard user={user} compact={compact} openPicture={() => navigation.navigate('picture')} />
      <View style={[s.row, styles.moments, compact && { marginTop: 12, marginBottom: 10 }]}>
        <T size={21} weight={700}>My moments</T>
        <Pressable accessibilityRole="button" style={[s.row, s.centered, styles.add]} hitSlop={5}
          onPress={() => navigation.navigate('compose')}>
          <Icon name="plus" weight="bold" size={18} color={C.violet} />
          <T size={15} weight={700} color={C.violet}>New post</T>
        </Pressable>
      </View>
      {failed
        ? <Button label="Reload moments" kind="secondary" onPress={() => setRetry(n => n + 1)} />
        : <Gallery posts={posts} navigation={navigation} />}
    </Page>
  );
}

export function Edit({ navigation }) {
  const compact = useCompactLayout();
  const { user, updateUser } = useApp();
  const [username, setUsername] = useState(user.userName || '');
  const [mail, setMail] = useState(user.email || '');
  const [phone, setPhone] = useState(phoneDigits(user.phone));
  const { busy, run, error, setError } = useAction();
  const save = () => run(async () => {
    const userName = username.trim().replace(/^@/, '');
    const email = cleanEmail(mail);
    if (!userName) return setError('Enter a username.');
    if (!validEmail(email)) return setError('Enter a valid email address.');
    if (phone.length !== 10) return setError('Enter a 10-digit phone number.');
    const details = DEMO ? { userName, email, phone } : { userName, phone };
    const result = await userModel.updateUser({ userId: user._id, ...details });
    if (!result.ok) return setError(result.duplicate ? duplicateMessage : saveFailure);
    await updateUser(details);
    navigation.replace('saved');
  });

  return (
    <Page scroll>
      <TopBar title="Edit profile" />
      <View style={s.content}>
        <Pressable accessibilityRole="button" style={[s.row, styles.changePhoto]}
          onPress={() => navigation.navigate('picture')}>
          <Avatar src={user.profileImage} size={66} />
          <View style={{ flex: 1 }}>
            <T size={17} weight={700}>Profile photo</T>
            <T size={15} weight={600} color={C.violet}>Change photo</T>
          </View>
          <Icon name="caret-right" size={22} color={C.grey} />
        </Pressable>
        <UserNameField value={username} onChangeText={setUsername} style={{ marginTop: compact ? 16 : 24 }} />
        <EmailField value={mail} onChangeText={setMail} style={s.next} editable={DEMO}
          label={DEMO ? 'Email' : 'Verified email'} icon={DEMO ? 'envelope-simple' : 'lock-key'} />
        <PhoneField value={phone} onChangeText={setPhone} style={s.next} onSubmitEditing={save} />
        <Pressable accessibilityRole="button" style={[s.row, styles.changePass, compact && { marginTop: 12 }]} onPress={() => navigation.navigate('password')}>
          <Icon name="lock-key" color={C.violet} />
          <T weight={600} style={{ flex: 1 }}>Change password</T>
          <Icon name="caret-right" size={20} color={C.grey} />
        </Pressable>
        {!DEMO && (
          <Pressable accessibilityRole="button" style={[s.row, styles.changePass, { marginTop: 0 }]}
            onPress={() => navigation.navigate('security')}>
            <Icon name="check-circle" color={C.violet} />
            <T weight={600} style={{ flex: 1 }}>Two-step verification</T>
            <T size={14} weight={600} color={user.twoFactorEnabled ? '#13775A' : C.grey}>
              {user.twoFactorEnabled ? 'On' : 'Off'}
            </T>
            <Icon name="caret-right" size={20} color={C.grey} />
          </Pressable>
        )}
        <View style={{ height: 1, marginTop: 13, backgroundColor: C.border }} />
        <ErrorNote message={error} />
        <Footer label="Save changes" busy={busy} onPress={save} second="Sign out"
          onSecond={() => navigation.navigate('logout')} color="#B12E53" />
      </View>
    </Page>
  );
}

export function Password({ navigation }) {
  const { user } = useApp();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, run, error, setError } = useAction();
  const save = () => run(async () => {
    if (!DEMO && !currentPassword) return setError('Enter your current password.');
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    const result = await userModel.updateUser({ userId: user._id, password, currentPassword });
    if (!result.ok) return setError(saveFailure);
    navigation.replace('saved');
  });
  return (
    <Page scroll>
      <TopBar title="Change password" />
      <View style={s.content}>
        <View style={[s.centered, styles.lock, !DEMO && { marginTop: 12 }]}>
          <Icon name="lock-key" color={C.violet} size={40} />
        </View>
        <T size={28} weight={800} style={{ marginTop: 26, lineHeight: 42 }}>New password</T>
        <T size={15} color={C.grey} weight={400} style={{ marginTop: 10, lineHeight: 25, marginBottom: DEMO ? 39 : 20 }}>
          Choose a password you haven’t used before.
        </T>
        {!DEMO && <CurrentPassword value={currentPassword} onChangeText={setCurrentPassword} style={{ marginBottom: 18 }} />}
        <NewPasswordFields password={password} setPassword={setPassword} confirm={confirm}
          setConfirm={setConfirm} onSubmit={save} />
        <ErrorNote message={error} />
        <Footer label="Save password" onPress={save} busy={busy} style={styles.final} />
      </View>
    </Page>
  );
}

export function Picture({ navigation }) {
  const { user } = useApp();
  return (
    <PhotoChooser src={user.profileImage} onClose={navigation.goBack}
      onPick={uri => navigation.replace('crop', { uri })} />
  );
}

export function Crop({ navigation, route }) {
  const { user, updateUser } = useApp();
  const { busy, run, error, setError } = useAction();
  const { uri } = route.params;
  const save = () => run(async () => {
    const result = await userModel.updateProfileImage(user._id, uri);
    if (!result.ok) return setError(saveFailure);
    await updateUser({ profileImage: result.data.user.profileImage });
    navigation.replace('saved');
  });
  return (
    <Page scroll>
      <TopBar title="Profile photo" />
      <View style={s.content}>
        <View style={[s.centered, styles.preview]}>
          <Photo src={uri} style={{ width: '86%', aspectRatio: 1, borderRadius: 250 }} />
        </View>
        <T center size={21} weight={700} style={{ marginTop: 47, lineHeight: 32 }}>Your new profile photo</T>
        <T center size={15} color={C.grey} weight={400} style={{ marginTop: 11, lineHeight: 25 }}>
          It stays hidden in anonymous chats.
        </T>
        <ErrorNote message={error} />
        <Footer label="Save photo" busy={busy} onPress={save} style={styles.final} />
      </View>
    </Page>
  );
}

export function Saved({ navigation }) {
  const { user } = useApp();
  const close = () => navigation.popTo('profile');
  return (
    <Page scroll>
      <TopBar title="Edit profile" onBack={close} />
      <View style={s.content}>
        <View style={[s.centered, styles.halo]}>
          <Avatar src={user.profileImage} size={152} />
          <View style={[s.centered, styles.success]}><Icon name="check" size={26} weight="bold" color={C.white} /></View>
          <Star x={-26} y={24} size={18} />
          <Star x={183} y={91} size={18} color="#F18F7C" />
        </View>
        <T size={29} center weight={800} style={{ marginTop: 48, lineHeight: 45 }}>Changes saved</T>
        <T color={C.grey} center weight={400} style={{ marginTop: 8, lineHeight: 27 }}>Your profile is up to date.</T>
        <Footer label="Back to profile" onPress={close} style={styles.final} />
      </View>
    </Page>
  );
}

export function Logout({ navigation }) {
  const { signOut } = useApp();
  const { busy, run, error } = useAction();
  return (
    <Sheet onClose={navigation.goBack}>
      <View style={[s.centered, styles.logout]}><Icon name="sign-out" color="#B12E53" size={32} /></View>
      <T center size={25} weight={800} style={{ marginTop: 16, lineHeight: 38 }}>Sign out?</T>
      <T center size={15} weight={400} color={C.grey} style={{ marginTop: 10, lineHeight: 26 }}>
        Sign back in to see your conversations.
      </T>
      <ErrorNote message={error} />
      <Button label="Sign out" onPress={() => run(signOut)} loading={busy}
        style={{ marginTop: 25, backgroundColor: '#B22B50' }} />
      <Button label="Cancel" kind="quiet" onPress={navigation.goBack} style={{ marginTop: 9 }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 4, height: 52, marginBottom: 18, justifyContent: 'space-between' },
  gear: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.light },
  hero: { height: 226, borderRadius: 27, overflow: 'hidden', alignItems: 'center' },
  fullPhoto: { position: 'absolute', width: '100%', height: '100%' },
  avatarRing: { marginTop: 12, padding: 4, borderRadius: 57, backgroundColor: C.white },
  camera: {
    position: 'absolute', bottom: 1, left: 0, width: 37, height: 37, borderRadius: 19,
    backgroundColor: C.violet, borderColor: C.white, borderWidth: 3,
  },
  moments: { marginTop: 22, height: 42, marginBottom: 18, justifyContent: 'space-between' },
  add: { minWidth: 110, height: 38, borderRadius: 21, backgroundColor: C.light, gap: 8 },
  empty: { height: 230, borderRadius: 23, backgroundColor: C.neutral },
  changePhoto: { gap: 17, height: 88, paddingHorizontal: 17, borderRadius: 20, marginTop: 8, backgroundColor: C.neutral },
  changePass: { marginTop: 24, paddingHorizontal: 18, gap: 16, height: 50 },
  lock: { alignSelf: 'flex-start', marginTop: 59, width: 82, height: 82, borderRadius: 41, backgroundColor: C.light },
  preview: { alignSelf: 'center', width: '100%', maxWidth: 390, aspectRatio: 1, marginTop: 44, borderRadius: 32, backgroundColor: C.light },
  final: { paddingBottom: 64 },
  halo: { marginTop: 93, alignSelf: 'center', width: 168, height: 168, borderRadius: 84, backgroundColor: C.light },
  success: {
    position: 'absolute', top: 123, left: 13, width: 50, height: 50, borderRadius: 25,
    borderWidth: 4, borderColor: C.white, backgroundColor: '#167957',
  },
  logout: { marginTop: 20, alignSelf: 'center', height: 66, width: 66, borderRadius: 33, backgroundColor: '#FFF0F3' },
});
