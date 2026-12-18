import React from 'react';
import { ActivityIndicator, I18nManager, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { C, Photo, T } from './components/ui';
import { MotionProvider, useAppMotion } from './components/motion';
import { fonts } from './components/fonts';
import { SessionProvider, useApp } from './session';
import { withTabs } from './screens/MainScreen';
import {
  RegistrationProvider, Welcome, Login, Identity, AvatarSetup, Credentials, Verify,
  Profile, Edit, Password, Picture, Crop, Saved, Logout, Security,
} from './screens/Account';
import { Feed, Comments, Compose, Camera, Preview, Published, Empty } from './screens/Feed';
import { Inbox, Search, Direct, Match } from './screens/Messages';

// The Hebrew layouts explicitly place leading actions on the right.
// Avoid applying Android's automatic left/right swap a second time.
I18nManager.swapLeftAndRightInRTL(false);

const Stack = createNativeStackNavigator();
const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.white, primary: C.violet } };
const screens = {
  welcome: Welcome, login: Login, identity: Identity, avatar: AvatarSetup,
  credentials: Credentials, verify: Verify,
};
const signedIn = {
  feed: withTabs(Feed), inbox: withTabs(Inbox), profile: withTabs(Profile),
  comments: Comments, compose: Compose, camera: Camera, preview: Preview,
  published: withTabs(Published), empty: Empty,
  search: Search, direct: Direct, match: Match,
  edit: Edit, security: Security, password: Password, picture: Picture, crop: Crop, saved: Saved, logout: Logout,
};
const modal = { presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } };
function options(name) {
  if (name === 'picture' || name === 'logout') return modal;
  if (['feed', 'inbox', 'profile'].includes(name)) return { animation: 'none' };
  if (['published', 'saved', 'match'].includes(name)) return { animation: 'fade' };
  if (['compose', 'camera'].includes(name)) return { animation: 'slide_from_bottom' };
  return {};
}

function Navigator() {
  const { user, ready } = useApp();
  const motion = useAppMotion();
  const [loaded, error] = useFonts(fonts);
  if (!ready || !loaded) {
    return (
      <View style={styles.launch}>
        <Photo src="logo" resizeMode="contain" style={styles.logo} />
        {error ? <T center>טעינת הגופנים נכשלה. כדאי לפתוח את האפליקציה מחדש.</T>
          : <ActivityIndicator color={C.violet} />}
      </View>
    );
  }
  const Wrapper = user ? React.Fragment : RegistrationProvider;
  return (
    <NavigationContainer theme={theme} direction="ltr">
      <Wrapper>
        <Stack.Navigator key={user?._id ?? 'onboarding'}
          screenOptions={{ headerShown: false, animation: 'slide_from_left', contentStyle: styles.screen }}>
          {Object.entries(user ? signedIn : screens).map(([name, component]) => (
            <Stack.Screen key={name} name={name} component={component}
              options={motion ? options(name) : { ...options(name), animation: 'none' }} />
          ))}
        </Stack.Navigator>
      </Wrapper>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" />
      <MotionProvider><SessionProvider><Navigator /></SessionProvider></MotionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  launch: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white, gap: 20 },
  logo: { width: 80, height: 72 },
  screen: { direction: 'ltr', backgroundColor: C.white },
});
