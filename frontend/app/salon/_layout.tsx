import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';

export default function SalonLayout() {
  const { colors } = useTheme();

  return (
    <Stack screenOptions={{ 
      headerShown: false,
      contentStyle: { backgroundColor: colors.background },
      animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right',
    }}>
      <Stack.Screen name="[id]" />
      <Stack.Screen name="success" options={{ gestureEnabled: false }} />
    </Stack>
  );
}