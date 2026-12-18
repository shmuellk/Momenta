import React, { createContext, memo, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import LottieView from 'lottie-react-native';

const art = {
  welcome: require('../assets/motion/welcome.json'),
  like: require('../assets/motion/like.json'),
  publish: require('../assets/motion/publish.json'),
  match: require('../assets/motion/match.json'),
  unlock: require('../assets/motion/unlock.json'),
};

const Motion = createContext(false);

// One pair of subscriptions for the whole app, including all feed rows.
export function MotionProvider({ children }) {
  const [reduced, setReduced] = useState(null);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    let pending = true;
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      pending = false;
      setReduced(value);
    });
    const state = AppState.addEventListener('change', value => setActive(value === 'active'));
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => { if (pending) setReduced(value); })
      .catch(() => { if (pending) setReduced(true); });
    return () => {
      pending = false;
      preference.remove();
      state.remove();
    };
  }, []);
  return <Motion.Provider value={active && reduced === false}>{children}</Motion.Provider>;
}

export const useAppMotion = () => useContext(Motion);

export function useMotionEnabled() {
  const available = useAppMotion();
  const focused = useIsFocused();
  return available && focused;
}

// Decorative artwork should never intercept touches or become a screen-reader stop.
export const MotionArt = memo(function MotionArt({ name, style, loop = false, onFinish }) {
  const enabled = useMotionEnabled();
  if (!enabled) return null;
  return (
    <LottieView key={name} source={art[name]} style={style} autoPlay loop={loop}
      resizeMode="contain" pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      onAnimationFinish={cancelled => { if (!cancelled && !loop) onFinish?.(); }}
      onAnimationFailure={error => {
        if (__DEV__) console.warn('Animation failed', name, error);
        onFinish?.();
      }} />
  );
});

// Run once for a new element. Returning from another screen settles it immediately.
export function Enter({ children, style, delay = 0, duration = 320, fromY = 10, fromScale = 0.97,
  fromAngle = 0, enabled = true }) {
  const motion = useMotionEnabled();
  const animate = motion && enabled;
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useEffect(() => {
    if (!animate) {
      progress.setValue(1);
      return;
    }
    const entrance = Animated.timing(progress, {
      toValue: 1, duration, delay, easing: Easing.bezier(0.2, 0.84, 0.32, 1),
      useNativeDriver: true, isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [animate, delay, duration, progress]);
  const range = (start, end) => progress.interpolate({ inputRange: [0, 1], outputRange: [start, end] });
  return (
    <Animated.View style={[style, animate && {
      opacity: progress,
      transform: [
        { translateY: range(fromY, 0) },
        { scale: range(fromScale, 1) },
        { rotate: range(fromAngle + 'deg', '0deg') },
      ],
    }]}>{children}</Animated.View>
  );
}
