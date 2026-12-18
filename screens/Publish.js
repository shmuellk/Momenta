import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, BackHandler, Easing, Linking, Pressable, StyleSheet, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Camera as DeviceCamera, CameraView } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { DEMO } from '../config';
import { useApp } from '../session';
import { createPost } from '../models/postModel';
import { elapsed } from '../components/PostCard';
import { MotionArt, useMotionEnabled } from '../components/motion';
import { Avatar, Button, C, font, Icon, Page, Photo, T, TopBar, useCompactLayout } from '../components/ui';

const sample = 40;

// Store the same square crop shown by the guide, including for HEIC photos.
async function prepare({ uri, width, height }) {
  const size = Math.min(width, height);
  const actions = [];
  if (size) {
    actions.push({ crop: {
      originX: Math.floor((width - size) / 2), originY: Math.floor((height - size) / 2),
      width: size, height: size,
    } });
    if (size > 1600) actions.push({ resize: { width: 1600 } });
  }
  return (await manipulateAsync(uri, actions, { compress: 0.9, format: SaveFormat.JPEG })).uri;
}

async function allowCamera() {
  try {
    const permission = await DeviceCamera.requestCameraPermissionsAsync();
    if (permission.granted) return true;
  } catch {
    Alert.alert('Camera unavailable', 'Choose a photo from your library instead.');
    return false;
  }
  Alert.alert('Camera access required', 'Allow camera access in your device settings to take a photo.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Settings', onPress: () => Linking.openSettings() },
  ]);
  return false;
}

function usePhotoSource(navigation, passedCaption, fromCamera = false) {
  const [busy, setBusy] = useState(false);
  function preview(image) {
    if (!navigation.isFocused()) return;
    const caption = passedCaption ?? (image === sample ? 'Worth getting up early for.' : '');
    if (fromCamera) navigation.replace('preview', { image, caption });
    else navigation.navigate('preview', { image, caption });
  }
  async function gallery() {
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!result.canceled) preview(await prepare(result.assets[0]));
    } catch {
      Alert.alert('Couldn’t open the photo', 'Try again or choose another photo.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, setBusy, preview, gallery };
}

function Collage({ onPress, disabled }) {
  const print = (id, x, y, width, height) => (
    <View style={[s.print, {
      left: `${x / 354 * 100}%`, top: `${y / 312 * 100}%`,
      width: `${width / 354 * 100}%`, height: `${height / 312 * 100}%`,
    }]}>
      <Photo src={id} style={s.printPhoto} />
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={DEMO ? 'Create a post with the sample photo' : 'Choose from library'}
      onPress={onPress} disabled={disabled} style={s.collage}>
      <Photo src="consent" style={s.cover} />
      {print(39, -26, 72, 146, 156)}
      {print(20, 235, 72, 146, 156)}
      <View style={s.backing} />
      {print(sample, 73, 39, 208, 226)}
      {[[44, 33, 22, '#9573EC'], [292, 45, 13, '#F09576'], [50, 249, 11, '#F09576'], [293, 239, 26, '#977BEE']].map(
        ([x, y, size, color]) => (
          <Icon key={x} name="star-four" weight="fill" size={size} color={color}
            style={{ position: 'absolute', top: `${y / 312 * 100}%`, left: `${x / 354 * 100}%` }} />
        ),
      )}
    </Pressable>
  );
}

function MediaButton({ primary, icon, label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [s.media, primary && { backgroundColor: C.violet }, pressed && { opacity: 0.8 }]}>
      <View style={[s.mediaDisc, primary && { backgroundColor: '#ffffff2e' }]}>
        <Icon name={icon} size={26} color={primary ? C.white : C.violet} />
      </View>
      <T size={18} weight={700} color={primary ? C.white : C.ink} style={{ flex: 1 }}>{label}</T>
      <Icon name="arrow-left" style={{ transform: [{ scaleX: -1 }] }} size={23} weight="bold" color={primary ? C.white : C.violet} />
    </Pressable>
  );
}

export function Compose({ navigation, route }) {
  const compact = useCompactLayout();
  const caption = route.params?.caption;
  const { busy, gallery, preview } = usePhotoSource(navigation, caption);
  async function openCamera() {
    if (DEMO || await allowCamera()) navigation.navigate('camera', { caption });
  }
  return (
    <Page scroll>
      <TopBar title="New post" />
      <View style={s.content}>
        <Collage disabled={busy} onPress={DEMO ? () => preview(sample) : gallery} />
        <T center size={28} weight={800} style={{ marginTop: 27, lineHeight: 44 }}>What will you share?</T>
        <T center size={15} weight={400} color={C.grey} style={{ lineHeight: 26, marginTop: 5 }}>
          Pick a photo, then add a caption.
        </T>
        <View style={[s.chooser, compact && { marginTop: 30 }]}>
          {busy && <ActivityIndicator color={C.violet} style={s.picking} />}
          <MediaButton primary icon="images" label="Choose from library" onPress={gallery} disabled={busy} />
          <MediaButton icon="camera" label="Take a photo" onPress={openCamera} disabled={busy} />
        </View>
      </View>
    </Page>
  );
}

export function Camera({ navigation, route }) {
  const { busy, setBusy, gallery, preview } = usePhotoSource(navigation, route.params?.caption, true);
  const [simulated, setSimulated] = useState(DEMO);
  const [ready, setReady] = useState(false);
  const camera = useRef(null);
  const focused = useIsFocused();
  const { height, width } = useWindowDimensions();
  const frameWidth = Math.min(width - 36, Math.max(245, (height - 325) * 354 / 490));

  async function capture() {
    if (simulated) return preview(sample);
    if (!ready || !camera.current || busy) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 1 });
      preview(await prepare(photo));
    } catch {
      Alert.alert('Couldn’t save photo', 'Try taking another photo.');
    } finally {
      setBusy(false);
    }
  }

  const device = simulated ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Switch to device camera" hitSlop={8}
      onPress={async () => { if (await allowCamera()) setSimulated(false); }}>
      <Icon name="camera" color={C.violet} size={26} />
    </Pressable>
  ) : undefined;
  return (
    <Page scroll>
      <TopBar title="Take a photo" trailing={device} />
      <View style={s.content}>
        <View style={[s.finder, { width: frameWidth }]}>
          {simulated ? <Photo src={sample} style={s.cover} /> : focused && (
            <CameraView style={StyleSheet.absoluteFill} ref={camera}
              onCameraReady={() => setReady(true)}
              onMountError={() => {
                Alert.alert('Couldn’t start the camera', 'Choose a photo from your library instead.');
                if (DEMO) setSimulated(true);
                else navigation.goBack();
              }} />
          )}
          <View style={s.shade} />
          <View style={{ width: '100%', aspectRatio: 1 }}>
            {['33.33%', '66.67%'].map(at => (
              <React.Fragment key={at}>
                <View style={[s.guide, { top: at, height: 1, width: '100%' }]} />
                <View style={[s.guide, { left: at, width: 1, height: '100%' }]} />
              </React.Fragment>
            ))}
          </View>
          <View style={s.shade} />
        </View>
        <View style={s.cameraActions}>
          <Pressable accessibilityRole="button" style={s.cameraSide} onPress={navigation.goBack} disabled={busy}>
            <T color={C.grey} weight={600}>Cancel</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Take photo"
            style={s.shutter} onPress={capture} disabled={busy || (!simulated && !ready)}>
            <View style={s.shutterDisc}>
              {busy ? <ActivityIndicator color={C.white} /> : <Icon name="camera" size={32} weight="fill" color={C.white} />}
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose from library" onPress={gallery} disabled={busy} style={s.cameraSide}>
            {simulated ? <Photo src={sample} style={s.thumbnail} /> : <Icon name="images" size={32} color={C.violet} />}
          </Pressable>
        </View>
        <T center size={15} color={C.violet} weight={600} style={{ marginTop: 11 }}>Take photo</T>
      </View>
    </Page>
  );
}

function Byline({ user, status, onPress, published }) {
  return (
    <Pressable style={s.byline} disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined}>
      <Avatar src={user.profileImage} size={46} />
      <View style={{ flex: 1 }}>
        <T size={17} weight={700} numberOfLines={1} style={{ lineHeight: 25 }}>{user.name || user.userName}</T>
        <T size={14} weight={400} color={C.grey} style={{ lineHeight: 21 }}>{status}</T>
      </View>
      {published && <View style={s.published}>
        <Icon name="check-circle" size={21} weight="fill" color={C.violet} />
        <T size={15} weight={700} color="#4925B5">Posted</T>
      </View>}
    </Pressable>
  );
}

export function Preview({ navigation, route }) {
  const { user } = useApp();
  const compact = useCompactLayout();
  const [caption, setCaption] = useState(route.params.caption);
  const [publishing, setPublishing] = useState(false);
  const { image } = route.params;
  const change = () => navigation.popTo('compose', { caption });

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !publishing });
    if (!publishing) return;
    // Keep a pending upload visible so Back can't submit the same draft twice.
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, [navigation, publishing]);

  async function publish() {
    setPublishing(true);
    try {
      const post = await createPost(user, image, caption);
      if (!navigation.isFocused()) return;
      // Back from the receipt must never reopen an already-submitted draft.
      const [feed] = navigation.getState().routes;
      navigation.reset({ routes: [feed, { name: 'published', params: { post, justPublished: true } }], index: 1 });
    } catch {
      Alert.alert('Couldn’t publish your post', 'Your photo and caption are still here. Try again.');
      setPublishing(false);
    }
  }

  return (
    <Page scroll>
      <TopBar title="Post preview" back={!publishing} onBack={change} />
      <View style={s.content}>
        <Byline user={user} status="This name appears on your post" />
        <View style={s.preview}>
          <Photo src={image} style={s.cover} />
          <Pressable accessibilityRole="button" style={s.change} onPress={change} disabled={publishing}>
            <Icon name="images" size={22} color={C.violet} />
            <T size={14} weight={600} color={C.dark}>Change photo</T>
          </Pressable>
        </View>
        <T size={15} weight={600} color={C.dark} style={{ marginTop: compact ? 12 : 19, lineHeight: 25 }}>Caption</T>
        <View style={[s.editor, compact && { height: 72 }]}>
          <TextInput
            accessibilityLabel="Caption" multiline editable={!publishing} style={s.caption}
            value={caption} onChangeText={setCaption} placeholder="What’s the story behind this moment?" placeholderTextColor={C.grey} />
          <Icon name="pencil-simple" size={20} color={C.grey} style={s.pencil} />
        </View>
        <View style={[s.submit, compact && { paddingTop: 16 }]}>
          <Button label="Share to feed" onPress={publish} loading={publishing} />
        </View>
      </View>
    </Page>
  );
}

function ReceiptPhoto({ image, compact, justPublished }) {
  const motion = useMotionEnabled();
  // The feed and profile also use this screen. Only a new receipt gets an entrance.
  const [fresh, setFresh] = useState(justPublished && motion);
  const progress = useRef(new Animated.Value(0)).current;
  const playing = fresh && motion;
  useEffect(() => {
    if (!playing) {
      setFresh(false);
      return;
    }
    const settle = Animated.timing(progress, {
      toValue: 1, duration: 790, easing: Easing.out(Easing.quad),
      useNativeDriver: true, isInteraction: false,
    });
    settle.start();
    return () => settle.stop();
  }, [playing, progress]);

  const paper = playing && {
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 0.72, 1], outputRange: [22, -2, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.91, 1.008, 1] }) },
      { rotate: progress.interpolate({ inputRange: [0, 0.72, 1], outputRange: ['-3deg', '0.45deg', '0deg'] }) },
    ],
  };
  return (
    <Animated.View style={[s.preview, compact && { aspectRatio: 1.06 }, centered, paper]} pointerEvents="none">
      <Photo src={image} style={s.cover} />
      {playing && <>
        <Animated.View style={[s.film, {
          opacity: progress.interpolate({ inputRange: [0, 0.82, 1], outputRange: [0.84, 0.08, 0] }),
        }]} />
        <MotionArt name="publish" style={s.printBurst} onFinish={() => setFresh(false)} />
      </>}
    </Animated.View>
  );
}

export function Published({ navigation, route }) {
  const { user } = useApp();
  const { post, justPublished = false } = route.params;
  const compact = useCompactLayout();
  const profile = () => navigation.popTo('profile');
  return (
    <Page bottom={false} scroll>
      <TopBar title="My moment" />
      <View style={{ paddingHorizontal: 18 }}>
        <Byline user={user} published status={elapsed(post.createdAt)} onPress={profile} />
        <ReceiptPhoto key={post._id} image={post.image} compact={compact} justPublished={justPublished} />
        {!!post.text && <T size={17} style={{ marginTop: 15, lineHeight: 28 }}>{post.text}</T>}
        <View style={[s.receipt, compact && s.compactReceipt]}>
          <Button label="Back to feed" onPress={() => navigation.popTo('feed')} />
          <Button label="My profile" kind="quiet" onPress={profile} style={compact && { height: 44 }} />
        </View>
      </View>
    </Page>
  );
}

const centered = { alignItems: 'center', justifyContent: 'center' };
const s = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 24 },
  collage: { marginTop: 21, width: '100%', aspectRatio: 354 / 312, overflow: 'hidden', borderRadius: 30, backgroundColor: C.light },
  print: { position: 'absolute', borderRadius: 23, backgroundColor: C.white, padding: 5 },
  backing: { position: 'absolute', left: '20.62%', width: '58.76%', top: '15.06%', height: '72.44%', borderRadius: 24, backgroundColor: '#D9CFF98F' },
  cover: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  printPhoto: { width: '100%', height: '100%', borderRadius: 18 },
  film: { ...StyleSheet.absoluteFillObject, backgroundColor: '#FFF2E1' },
  printBurst: { position: 'absolute', width: 148, height: 148 },
  chooser: { marginTop: 45, gap: 12 },
  picking: { position: 'absolute', top: -32, alignSelf: 'center' },
  media: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 76, backgroundColor: C.neutral, borderRadius: 21, paddingHorizontal: 19 },
  mediaDisc: { ...centered, width: 44, height: 44, borderRadius: 22, backgroundColor: C.white },
  finder: { alignSelf: 'center', marginTop: 9, aspectRatio: 354 / 490, borderRadius: 28, overflow: 'hidden', backgroundColor: C.dark },
  shade: { flex: 1, backgroundColor: '#1B192E66' },
  guide: { position: 'absolute', backgroundColor: '#ffffff6e' },
  cameraActions: { marginTop: 46, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cameraSide: { ...centered, width: 68, height: 55 },
  thumbnail: { width: 51, height: 51, borderRadius: 13 },
  shutter: { ...centered, width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: C.violet },
  shutterDisc: { ...centered, width: 70, height: 70, borderRadius: 35, backgroundColor: C.violet },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 48, marginTop: 9 },
  preview: { width: '100%', height: 'auto', aspectRatio: 354 / 350, overflow: 'hidden', borderRadius: 24, backgroundColor: C.neutral, marginTop: 16 },
  change: { ...centered, position: 'absolute', bottom: 14, left: 14, flexDirection: 'row', gap: 9, backgroundColor: C.white, height: 44, minWidth: 143, borderRadius: 22 },
  editor: { marginTop: 8, backgroundColor: C.neutral, borderRadius: 18, height: 92, paddingHorizontal: 15, paddingVertical: 12 },
  caption: { flex: 1, color: C.ink, fontSize: 17, fontFamily: font(400), includeFontPadding: false, textAlign: 'left', textAlignVertical: 'top', writingDirection: 'ltr', padding: 0, paddingRight: 27 },
  pencil: { position: 'absolute', right: 16, bottom: 17 },
  submit: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 24, paddingBottom: 14 },
  published: { ...centered, flexDirection: 'row', gap: 6, backgroundColor: C.light, borderRadius: 19, minWidth: 96, minHeight: 37 },
  compactReceipt: { marginTop: 9, paddingTop: 11, gap: 2 },
  receipt: { borderTopWidth: 1, borderColor: C.border, marginTop: 21, paddingTop: 35, gap: 12, paddingBottom: 9 },
});
