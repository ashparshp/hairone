import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { Chip, Field } from "../ui/Kit";
import { UserAvatar } from "../UserAvatar";
import { Sheet } from "../ui/Sheet";

const GENDERS = [
  { key: "male", label: "Male" },
  { key: "female", label: "Female" },
  { key: "other", label: "Other" },
];

type Props = { visible: boolean; onClose: () => void };

export function EditProfileSheet({ visible, onClose }: Props) {
  const { user, token, login } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setName(user?.name || "");
    setEmail(user?.email || "");
    setGender(user?.gender || "");
    setAvatar(user?.avatar || null);
    setError("");
    // Only when it opens: a profile that loads later must not undo what is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled) setAvatar(result.assets[0].uri);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("email", email);
      if (gender) formData.append("gender", gender);

      const removePhoto = !avatar && !!user?.avatar;
      if (removePhoto) formData.append("removeAvatar", "true");

      if (avatar && avatar !== user?.avatar) {
        const filename = avatar.split("/").pop() || "avatar.jpg";
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image/jpeg`;
        // @ts-ignore
        formData.append("avatar", { uri: avatar, name: filename, type });
      }

      const res = await api.put("/auth/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      // The server leaves the avatar out when there is none.
      if (token) login(token, { ...user, avatar: undefined, ...res.data });
      onClose();
      if (removePhoto && res.data.avatar) {
        showToast("Saved, but the photo could not be removed", "error");
      } else {
        showToast("Profile saved", "success");
      }
    } catch (e) {
      setError(getErrorMessage(e, "Your profile was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      title="Edit profile"
      confirmLabel="Save"
      busy={saving}
      error={error}
      onConfirm={save}
      onClose={onClose}
    >
      <View style={styles.photo}>
        <TouchableOpacity
          onPress={pickImage}
          accessibilityRole="button"
          accessibilityLabel="Choose a photo"
        >
          <UserAvatar uri={avatar} name={name || user?.name} size={64} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={pickImage}
          style={styles.link}
          accessibilityRole="button"
        >
          <Text style={[styles.linkText, { color: colors.text }]}>
            {avatar ? "Change photo" : "Add photo"}
          </Text>
        </TouchableOpacity>
        {avatar ? (
          <TouchableOpacity
            onPress={() => setAvatar(null)}
            style={styles.link}
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
          >
            <Text style={[styles.linkText, { color: colors.textMuted }]}>
              Remove
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Your full name"
        autoComplete="name"
        maxLength={80}
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
      />
      <View>
        <Text style={[styles.label, { color: colors.text }]}>Gender</Text>
        <View style={styles.chips}>
          {GENDERS.map(({ key, label }) => (
            <Chip
              key={key}
              label={label}
              active={gender === key}
              onPress={() => setGender(key)}
              style={styles.chip}
            />
          ))}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  photo: { flexDirection: "row", alignItems: "center", gap: 16 },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15, fontWeight: "600" },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  chips: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, minHeight: 44, borderRadius: 22, paddingHorizontal: 8 },
});
