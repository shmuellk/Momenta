import React, { createContext, forwardRef, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Image,
  KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useMotionEnabled } from './motion';
import { API_URL, DEMO } from '../config';
import { images, icons } from './artwork';
import { font } from './fonts';

export { images, font };
export const C = {
  violet: '#6241E9', dark: '#1B192E', ink: '#181628', grey: '#69687C',
  muted: '#767489', neutral: '#F5F5F9', light: '#F0ECFF', border: '#EDEDF3',
  white: '#FFFFFF', pink: '#F24E71',
};

export const HasTabs = createContext(false);

// Three-button navigation can leave a 780dp Android screen with just 688dp of usable content.
export function useCompactLayout() {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  return height - Math.max(44, top) - Math.max(12, bottom) < 750;
}

export function Page({
  children, scroll = false, style, contentContainerStyle,
  background = C.white, keyboard = true, top = true, bottom = true,
}) {
  const insets = useSafeAreaInsets();
  const tabs = useContext(HasTabs);
  const padding = {
    paddingTop: top ? Math.max(44, insets.top) : 0,
    paddingBottom: bottom && !tabs ? Math.max(12, insets.bottom) : 0,
  };
  return (
    <KeyboardAvoidingView
      enabled={keyboard}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[s.screen, { backgroundColor: background }, padding, style]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {children}
        </ScrollView>
      ) : contentContainerStyle ? (
        <View style={[s.screen, contentContainerStyle]}>{children}</View>
      ) : children}
    </KeyboardAvoidingView>
  );
}

export function T({ children, size = 16, weight = 500, color = C.ink, center, ltr, style, ...props }) {
  return (
    <Text maxFontSizeMultiplier={1.45} style={[{
      includeFontPadding: false, fontFamily: font(weight, ltr), fontSize: size, color,
      writingDirection: ltr ? 'ltr' : 'rtl',
      textAlign: center ? 'center' : ltr ? 'left' : 'right',
    }, style]} {...props}>{children}</Text>
  );
}

export function Icon({ name, size = 24, weight = 'regular', color = C.ink, style }) {
  const asset = icons[name + '-' + weight] || icons[name + '-regular'] ||
    icons[name + '-bold'] || icons[name + '-fill'];
  if (!asset && __DEV__) console.warn('Missing icon', name);
  return <Image accessible={false} fadeDuration={0} source={asset}
    style={[{ width: size, height: size, tintColor: color }, style]} resizeMode="contain" />;
}

export function source(src) {
  if (!src) return undefined;
  if (Object.hasOwn(images, src)) return images[src];
  if (typeof src === 'number') return src;
  const value = typeof src === 'string' ? src : src.uri;
  if (!value) return undefined;
  if (/^(file|content|data|asset|ph):/i.test(value)) return { uri: value };
  if (DEMO) return undefined;
  return { uri: /^https?:\/\//i.test(value) ? value : API_URL + '/' + value.replace(/^\/+/, '') };
}

export function Photo({ src, style, ...props }) {
  return <Image resizeMode="cover" source={source(src)} style={[{ width: 'auto', height: 'auto' }, style]} {...props} />;
}

export function Avatar({ src, size = 44, style }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  const shape = { width: size, height: size, borderRadius: size / 2, backgroundColor: C.light };
  return !failed && source(src) ? (
    <Photo src={src} style={[shape, style]} onError={() => setFailed(true)} />
  ) : (
    <View style={[shape, s.center, style]}>
      <Icon name="user" size={size * 0.54} color={C.violet} />
    </View>
  );
}

export function TopBar({ title, back = true, onBack, left, style }) {
  const navigation = useNavigation();
  return (
    <View style={[s.header, style]}>
      <T accessibilityRole="header" center size={20} weight={700} color={C.dark}
        style={{ marginHorizontal: 54 }} numberOfLines={1}>{title}</T>
      {back && <Pressable accessibilityRole="button" accessibilityLabel="חזרה"
        onPress={onBack || navigation.goBack} style={[s.back, s.center]}>
        <Icon name="caret-right" weight="bold" size={26} />
      </Pressable>}
      {left && <View style={s.left}>{left}</View>}
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label, onPress, kind = 'primary', style, textStyle, disabled, loading, ...props
}) {
  const primary = kind === 'primary';
  const quiet = kind === 'quiet';
  const color = primary ? C.white : quiet ? C.violet : '#4C339C';
  const motion = useMotionEnabled();
  const press = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion || disabled || loading) press.setValue(0);
    return () => press.stopAnimation();
  }, [press, motion, disabled, loading]);
  function feedback(down) {
    if (!motion) return press.setValue(down ? 1 : 0);
    const settings = { useNativeDriver: true, isInteraction: false };
    if (down) Animated.timing(press, { ...settings, toValue: 1, duration: 85 }).start();
    else Animated.spring(press, { ...settings, toValue: 0, speed: 32, bounciness: 5 }).start();
  }
  return (
    <AnimatedPressable onPress={onPress} disabled={disabled || loading}
      onPressIn={() => feedback(true)} onPressOut={() => feedback(false)}
      accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      style={[
        s.button, primary ? { backgroundColor: C.violet } : !quiet && s.secondary,
        style, {
          opacity: disabled ? 0.48 : press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82], extrapolate: 'clamp' }),
          transform: motion ? [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }] : [],
        },
      ]} {...props}>
      {loading ? <ActivityIndicator color={color} /> :
        <T center color={color} weight={quiet ? 600 : 700} size={quiet ? 15.5 : 16.5}
          style={textStyle}>{label}</T>}
    </AnimatedPressable>
  );
}

export const Field = forwardRef(function Field({
  label, icon, error, ltr = false, style, inputStyle, secureTextEntry, ...props
}, ref) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={style}>
      {!!label && <T size={15} color={C.dark} weight={600} style={s.fieldLabel}>{label}</T>}
      <View style={[s.inputGroup, focused && s.focused, !!error && s.error]}>
        {!!icon && <Icon name={icon} size={23} color={error ? '#C13755' : C.grey} />}
        <TextInput
          ref={ref} placeholderTextColor={C.grey} accessibilityLabel={label}
          selectionColor={C.violet} maxFontSizeMultiplier={1.3}
          {...props} secureTextEntry={secureTextEntry && !visible}
          onFocus={event => { setFocused(true); props.onFocus?.(event); }}
          onBlur={event => { setFocused(false); props.onBlur?.(event); }}
          style={[s.input, {
            textAlign: ltr ? 'left' : 'right', writingDirection: ltr ? 'ltr' : 'rtl',
            fontFamily: font(500, ltr),
          }, inputStyle]} />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" hitSlop={10}
            accessibilityLabel={visible ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
            onPress={() => setVisible(!visible)}>
            <Icon name={visible ? 'eye' : 'eye-slash'} color={C.grey} size={22} />
          </Pressable>
        )}
      </View>
      {typeof error === 'string' && !!error && (
        <T accessibilityLiveRegion="polite" size={14} color="#AB214A"
          style={{ marginTop: 5 }}>{error}</T>
      )}
    </View>
  );
});

export function Mascot({ name = 'violet', size = 60, style }) {
  const phase = useRef(new Animated.Value(0)).current;
  const motion = useMotionEnabled();
  useEffect(() => {
    if (!motion) return;
    const duration = name === 'peach' ? 1530 : 1980;
    const move = toValue => Animated.timing(phase, {
      toValue, duration, useNativeDriver: true, isInteraction: false,
      easing: Easing.inOut(Easing.sin),
    });
    const loop = Animated.loop(Animated.sequence([move(1), move(0)]));
    loop.start();
    return () => {
      loop.stop();
      phase.setValue(0);
    };
  }, [motion, name, phase]);
  const translateY = phase.interpolate({ inputRange: [0, 1], outputRange: [0, -Math.min(size * 0.05, 6)] });
  const rotate = phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', name === 'peach' ? '3deg' : '-3deg'] });
  return <Animated.View style={[{ width: size, height: size }, style]}>
    <Animated.Image accessible={false} source={images[name]}
      style={{ width: size, height: size, transform: [{ translateY }, { rotate }] }} />
  </Animated.View>;
}

const stars = [
  [0, 0.26, 0.11, '#916DFA'], [0.22, 0.04, 0.065, C.violet],
  [0.91, 0.08, 0.115, '#F18F7C'], [0.87, 0.5, 0.06, '#936DFF'],
];
export function Duo({ size = 200, style }) {
  const place = (x, y) => ({ position: 'absolute', top: size * y, left: size * x });
  return (
    <View style={[{ width: size, height: size * 0.64 }, style]} pointerEvents="none">
      <Mascot size={size * 0.61} style={place(0.04, 0.01)} />
      <Mascot name="peach" size={size * 0.58} style={place(0.38, 0.02)} />
      {stars.map(([x, y, d, color]) => <Icon key={color} name="star-four" size={size * d}
        weight="fill" color={color} style={place(x, y)} />)}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, direction: 'ltr' },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { height: 66, justifyContent: 'center', paddingBottom: 4, backgroundColor: C.white },
  back: { position: 'absolute', right: 11, top: 8, height: 48, width: 48 },
  left: { position: 'absolute', left: 18, top: 8, height: 48, justifyContent: 'center' },
  button: { height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: C.white, borderWidth: 1, borderColor: '#DBD5F4' },
  fieldLabel: { lineHeight: 24, marginBottom: 7 },
  inputGroup: {
    height: 52, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.neutral,
    borderWidth: 1, borderColor: '#EDECF3', flexDirection: 'row-reverse', alignItems: 'center', gap: 14,
  },
  focused: { borderColor: C.violet },
  input: { flex: 1, padding: 0, height: 50, includeFontPadding: false, fontSize: 15.5, color: C.ink },
  error: { borderColor: '#D13354', backgroundColor: '#FFF6F7' },
});
