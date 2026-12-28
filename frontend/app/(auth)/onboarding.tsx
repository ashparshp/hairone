import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { getPersonErrors, PersonFields } from '../../components/profile/PersonFields';
import { FadeInView } from '../../components/AnimatedViews';
import { Button, once, PRESSED, TextButton } from '../../components/ui/Kit';
import { UserAvatar } from '../../components/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/adminDisplay';

export default function OnboardingScreen() {
  const { user, token, login, dismissOnboarding } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [person, setPerson] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    gender: user?.gender ?? '',
  });
  const [avatar, setAvatar] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);

  const goToApp = () => {
    if (user?.role === 'admin') {
      router.replace('/admin/(tabs)' as any);
      return;
    }
    if (user?.role === 'owner') {
      router.replace('/(tabs)/dashboard');
      return;
    }
    router.replace('/(tabs)/home');
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled) {
      setAvatar(result.assets[0].uri);
    }
  };

  const handleSkip = async () => {
    setSkipping(true);
    try {
      await dismissOnboarding();
      goToApp();
    } catch (e) {
      console.log(e);
      showToast('Could not skip setup', 'error');
    } finally {
      setSkipping(false);
    }
  };

  const handleContinue = async () => {
    const errors = getPersonErrors(person);
    setShowErrors(true);
    if (errors.name || errors.email) return;

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', person.name.trim());
      formData.append('email', person.email.trim());
      if (person.gender) formData.append('gender', person.gender);

      if (avatar) {
        const filename = avatar.split('/').pop() || 'avatar.jpg';
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : 'image/jpeg';
        // @ts-ignore
        formData.append('avatar', { uri: avatar, name: filename, type });
      }

      const res = await api.put('/auth/profile', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      // First this: it keeps the profile as it was, and the login the new one.
      await dismissOnboarding();
      if (token) {
        await login(token, { ...user, ...res.data });
      }
      goToApp();
    } catch (e) {
      console.log(e);
      showToast(getErrorMessage(e, 'Your profile was not saved. Try again.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fill}
      >
        <TextButton
          label="Skip"
          tone="muted"
          onPress={handleSkip}
          busy={skipping}
          disabled={saving}
          style={styles.skip}
        />

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInView duration={380}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              Set up your profile
            </Text>
            <Text style={[styles.text, { color: colors.textMuted }]}>
              Salons see your name when you book.
            </Text>

            <TouchableOpacity
              onPress={once(pickImage)}
              style={styles.photo}
              activeOpacity={PRESSED}
              accessibilityRole="button"
              accessibilityLabel={avatar ? 'Change photo' : 'Add a photo, optional'}
            >
              {avatar ? (
                <UserAvatar uri={avatar} name={person.name} size={PHOTO} />
              ) : (
                <View
                  style={[
                    styles.noPhoto,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Camera size={24} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.photoText}>
                <Text style={[styles.photoLabel, { color: colors.text }]}>
                  {avatar ? 'Change photo' : 'Add a photo'}
                </Text>
                {avatar ? null : (
                  <Text style={[styles.optional, { color: colors.textMuted }]}>Optional</Text>
                )}
              </View>
            </TouchableOpacity>

            <PersonFields person={person} onChange={setPerson} showErrors={showErrors} />

            <Button
              label="Continue"
              onPress={handleContinue}
              busy={saving}
              disabled={skipping}
              style={styles.button}
            />
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const PHOTO = 72;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  skip: { alignSelf: 'flex-end', marginRight: 20, paddingLeft: 16 },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  title: { fontSize: 28, fontWeight: 'bold', letterSpacing: -0.4 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  photo: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 24 },
  noPhoto: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: PHOTO / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoText: { flex: 1 },
  photoLabel: { fontSize: 15, fontWeight: '600' },
  optional: { fontSize: 14, marginTop: 2 },
  button: { marginTop: 32 },
});
