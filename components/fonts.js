import { Heebo_400Regular } from '@expo-google-fonts/heebo/400Regular';
import { Heebo_500Medium } from '@expo-google-fonts/heebo/500Medium';
import { Heebo_600SemiBold } from '@expo-google-fonts/heebo/600SemiBold';
import { Heebo_700Bold } from '@expo-google-fonts/heebo/700Bold';
import { Heebo_800ExtraBold } from '@expo-google-fonts/heebo/800ExtraBold';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';

export const fonts = {
  Heebo400: Heebo_400Regular,
  Heebo500: Heebo_500Medium,
  Heebo600: Heebo_600SemiBold,
  Heebo700: Heebo_700Bold,
  Heebo800: Heebo_800ExtraBold,
  Manrope400: Manrope_400Regular,
  Manrope500: Manrope_500Medium,
  Manrope600: Manrope_600SemiBold,
  Manrope700: Manrope_700Bold,
  Manrope800: Manrope_800ExtraBold,
};
export const font = (weight = 500, ltr = false) =>
  (ltr ? 'Manrope' : 'Heebo') + Math.min(800, Math.max(400, Math.round(Number(weight) / 100) * 100));
