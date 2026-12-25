import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { Button, Chip, Field } from '../../components/ui/Kit';
import { UserAvatar } from '../../components/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';

export default function OnboardingScreen() {
  const { user, token, login, dismissOnboarding } = useAuth();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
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
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter your name');
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError('Please enter a valid email');
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', trimmedName);
      formData.append('email', email.trim());
      formData.append('gender', gender);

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

      if (token) {
        await login(token, { ...user, ...res.data });
      }
      goToApp();
    } catch (e) {
      console.log(e);
      showToast('Failed to save profile', 'error');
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
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={handleSkip}
            disabled={skipping || saving}
            style={styles.skip}
            accessibilityRole="button"
            accessibilityLabel="Skip"
          >
            {skipping ? (
              <ActivityIndicator color={colors.textMuted} size="small" />
            ) : (
              <Text style={[styles.link, { color: colors.textMuted }]}>Skip</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            Set up your profile
          </Text>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            Salons see your name when you book.
          </Text>

          <TouchableOpacity
            onPress={pickImage}
            style={styles.photo}
            accessibilityRole="button"
            accessibilityLabel={avatar ? 'Change photo' : 'Add a photo, optional'}
          >
            {avatar ? (
              <UserAvatar uri={avatar} name={name} size={PHOTO} />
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
              <Text style={[styles.link, { color: colors.text }]}>
                {avatar ? 'Change photo' : 'Add a photo'}
              </Text>
              {avatar ? null : (
                <Text style={[styles.optional, { color: colors.textMuted }]}>Optional</Text>
              )}
            </View>
          </TouchableOpacity>

          <Field
            label="Name"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setNameError('');
            }}
            error={nameError}
            placeholder="Your name"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            containerStyle={styles.field}
          />
          <Field
            label="Email (optional)"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setEmailError('');
            }}
            error={emailError}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            containerStyle={styles.field}
          />

          <Text style={[styles.label, { color: colors.text }]}>Gender</Text>
          <View style={styles.genderRow}>
            {GENDERS.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                active={gender === option.key}
                onPress={() => setGender(option.key)}
                style={styles.gender}
              />
            ))}
          </View>

          <Button
            label="Continue"
            onPress={handleContinue}
            busy={saving}
            disabled={skipping}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const PHOTO = 72;

const GENDERS = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
] as const;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20 },
  skip: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  link: { fontSize: 16, fontWeight: '600' },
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
  optional: { fontSize: 14, marginTop: 2 },
  field: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  genderRow: { flexDirection: 'row', gap: 8, marginBottom: 32 },
  gender: { flex: 1, minHeight: 50, borderRadius: 14, paddingHorizontal: 8 },
});
