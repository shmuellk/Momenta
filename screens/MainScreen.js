import React, { useLayoutEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, C, HasTabs, Icon, T } from '../components/ui';
import { useMotionEnabled } from '../components/motion';
import { useApp } from '../session';

const tabs = [
  { id: 'feed', label: 'בית', icon: 'house' },
  { id: 'inbox', label: 'שיחות', icon: 'chats-circle' },
  { id: 'profile', label: 'פרופיל' },
];

export function withTabs(Screen) {
  function TabScreen(props) {
    const { route, navigation } = props;
    const { bottom } = useSafeAreaInsets();
    const { user, unread } = useApp();
    const active = route.name === 'published' ? 'feed' : route.name;
    const motion = useMotionEnabled() && route.name !== 'published';
    const arrival = useRef(new Animated.Value(motion ? 0 : 1)).current;
    useLayoutEffect(() => {
      if (!motion) {
        arrival.setValue(1);
        return;
      }
      arrival.setValue(0);
      const transition = Animated.timing(arrival, {
        toValue: 1, duration: 330, easing: Easing.out(Easing.quad),
        useNativeDriver: true, isInteraction: false,
      });
      transition.start();
      return () => transition.stop();
    }, [arrival, motion]);
    const tabMotion = {
      transform: [
        { translateY: arrival.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, -3, 0] }) },
        { scale: arrival.interpolate({ inputRange: [0, 0.48, 0.84, 1], outputRange: [0.84, 1.13, 0.98, 1] }) },
      ],
    };

    function changeTab(id) {
      if (route.name !== id) navigation.navigate(id, undefined, { pop: true });
    }

    return (
      <HasTabs.Provider value>
        <View style={styles.root}>
          <Animated.View style={[styles.content, motion && {
            opacity: arrival.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.75, 1, 1] }),
            transform: [{ translateY: arrival.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
          }]}><Screen {...props} /></Animated.View>
          <View style={[styles.bar, { paddingBottom: Math.max(10, bottom) }]}>
            {tabs.map(({ id, label, icon }) => {
              const selected = id === active;
              const color = selected ? C.violet : C.grey;
              const hasAlert = id === 'inbox' && unread;
              return (
                <Pressable key={id} testID={'tab-' + id}
                  accessibilityRole="tab" accessibilityState={{ selected }}
                  accessibilityLabel={label + (hasAlert ? ', הודעות חדשות' : '')}
                  onPress={() => changeTab(id)}
                  style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}>
                  <Animated.View style={[styles.symbol, selected && motion && tabMotion]}>
                    {icon ? <Icon name={icon} weight={selected ? 'fill' : 'regular'} color={color} size={28} />
                      : <View style={[styles.ring, selected && styles.selected]}>
                          <Avatar src={user?.profileImage} size={26} />
                        </View>}
                    {hasAlert && <View style={styles.unread} />}
                  </Animated.View>
                  <T center color={color} size={12.5} weight={selected ? 700 : 500}
                    style={styles.label}>{label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      </HasTabs.Provider>
    );
  }
  TabScreen.displayName = 'Tab(' + Screen.name + ')';
  return TabScreen;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.white, direction: 'ltr' },
  content: { flex: 1, overflow: 'hidden' },
  bar: {
    flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: C.border,
    paddingHorizontal: 16, backgroundColor: C.white,
  },
  tab: { flex: 1, alignItems: 'center', height: 65, paddingTop: 6 },
  symbol: { height: 32, width: 32, justifyContent: 'center', alignItems: 'center' },
  label: { lineHeight: 19, marginTop: 1 },
  unread: { position: 'absolute', right: -4, top: 0, width: 12, height: 12, borderRadius: 6,
    backgroundColor: C.pink, borderColor: C.white, borderWidth: 2 },
  ring: { padding: 1, borderRadius: 17, borderWidth: 1.5, borderColor: 'transparent' },
  selected: { borderColor: C.violet },
});
