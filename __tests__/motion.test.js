import React from 'react';
import { act, create } from 'react-test-renderer';
import { AccessibilityInfo, AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { MotionArt, MotionProvider } from '../components/motion';

jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }));
jest.mock('lottie-react-native', () => 'LottieView');

let screen;
let preferenceChanged;
let appStateChanged;

beforeEach(() => {
  useIsFocused.mockReturnValue(true);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((event, callback) => {
    if (event === 'reduceMotionChanged') preferenceChanged = callback;
    return { remove: jest.fn() };
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, callback) => {
    if (event === 'change') appStateChanged = callback;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
  jest.restoreAllMocks();
});

async function show(props) {
  const view = <MotionProvider><MotionArt {...props} /></MotionProvider>;
  await act(async () => {
    if (screen) screen.update(view);
    else screen = create(view);
  });
}

test('ambient art is suspended outside the foreground and respects reduced motion', async () => {
  const props = { name: 'match', loop: true };
  await show(props);
  expect(screen.toJSON().props).toMatchObject({ autoPlay: true, loop: true, pointerEvents: 'none' });
  act(() => appStateChanged('background'));
  expect(screen.toJSON()).toBeNull();
  act(() => preferenceChanged(true));
  act(() => appStateChanged('active'));
  expect(screen.toJSON()).toBeNull();
  act(() => preferenceChanged(false));
  expect(screen.toJSON()).not.toBeNull();
  useIsFocused.mockReturnValue(false);
  await show({ ...props, style: { width: 220 } });
  expect(screen.toJSON()).toBeNull();
});

test('a late system read cannot overrule a newer accessibility preference', async () => {
  let resolve;
  AccessibilityInfo.isReduceMotionEnabled.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await show({ name: 'welcome', loop: true });
  expect(screen.toJSON()).toBeNull();
  act(() => preferenceChanged(true));
  await act(async () => resolve(false));
  expect(screen.toJSON()).toBeNull();
});

test.each(['like', 'publish', 'unlock'])('%s completes only after the one-shot ends', async name => {
  const onFinish = jest.fn();
  await show({ name, onFinish });
  const { props } = screen.toJSON();
  expect(props.loop).toBe(false);
  expect(props.source.layers.length).toBeGreaterThan(0);
  expect(props.source.assets).toEqual([]);
  props.onAnimationFinish(true);
  expect(onFinish).not.toHaveBeenCalled();
  props.onAnimationFinish(false);
  expect(onFinish).toHaveBeenCalledTimes(1);
});
