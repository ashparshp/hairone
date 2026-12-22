import { Stack, Redirect } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { ActivityIndicator, View } from 'react-native';
import { AdminDataProvider } from '../../components/admin/AdminData';

export default function AdminLayout() {
  const { colors } = useTheme();
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={{flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center'}}>
        <ActivityIndicator color={colors.tint} size="large" />
      </View>
    );
  }

  // Security Check: Only Admin can access this layout
  if (!user || user.role !== 'admin') {
    return <Redirect href="/(tabs)/home" />;
  }

  return (
    <AdminDataProvider>
      <Stack screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background }
      }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="shop/[id]" />
        <Stack.Screen name="settlement/[id]" />
        <Stack.Screen name="ticket/[id]" />
      </Stack>
    </AdminDataProvider>
  );
}
