import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Camera } from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import {
  normalizeIndianPhone,
  phoneProblem,
  typedPhone,
} from "../../utils/phone";
import PhoneNumberField from "../auth/PhoneNumberField";
import { once, TextButton } from "../ui/Kit";
import { Press } from "../ui/Press";
import { UserAvatar } from "../UserAvatar";
import { Sheet } from "../ui/Sheet";
import { getPersonErrors, PersonFields } from "./PersonFields";

type Props = { visible: boolean; onClose: () => void };

export function EditProfileSheet({ visible, onClose }: Props) {
  const { user, token, login } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const [person, setPerson] = useState({ name: "", email: "", gender: "" });
  const [showErrors, setShowErrors] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [phone, setPhone] = useState("");
  const canChangePhone = user?.phoneVerified === false;
  const number = normalizeIndianPhone(phone);

  useEffect(() => {
    if (!visible) return;
    setPerson({
      name: user?.name || "",
      email: user?.email || "",
      gender: user?.gender || "",
    });
    setPhone(user?.phone || "");
    setShowErrors(false);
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
    const errors = getPersonErrors(person);
    setShowErrors(true);
    setError("");
    if (errors.name || errors.email || (canChangePhone && !number)) return;
    setSaving(true);
    try {
      // First, because another account may already have this number.
      if (canChangePhone && number !== user?.phone) {
        await api.put("/auth/phone", { phone: number });
      }
      const formData = new FormData();
      formData.append("name", person.name.trim());
      formData.append("email", person.email.trim());
      if (person.gender) formData.append("gender", person.gender);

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

  const changed =
    person.name.trim() !== (user?.name || "") ||
    person.email.trim() !== (user?.email || "") ||
    person.gender !== (user?.gender || "") ||
    (canChangePhone && number !== user?.phone) ||
    avatar !== (user?.avatar || null);

  return (
    <Sheet
      visible={visible}
      title="Edit profile"
      confirmLabel="Save"
      disabled={!changed}
      busy={saving}
      error={error}
      onConfirm={save}
      onClose={onClose}
    >
      <View style={styles.photo}>
        <Press
          onPress={once(pickImage)}
          accessibilityRole="button"
          accessibilityLabel={avatar ? "Change photo" : "Add a photo"}
        >
          <UserAvatar uri={avatar} name={person.name || user?.name} size={92} />
          <View
            style={[
              styles.camera,
              {
                backgroundColor: colors.buttonBackground,
                borderColor: colors.background,
              },
            ]}
          >
            <Camera size={16} color={colors.buttonText} />
          </View>
        </Press>
        {avatar ? (
          <TextButton
            label="Remove photo"
            tone="muted"
            onPress={() => setAvatar(null)}
          />
        ) : null}
      </View>
      <PersonFields
        person={person}
        onChange={setPerson}
        showErrors={showErrors}
      />
      {canChangePhone ? (
        <PhoneNumberField
          value={phone}
          onChangeText={(text) => setPhone(typedPhone(text))}
          error={
            phoneProblem(phone) ||
            (showErrors && !number ? "Please enter your number" : undefined)
          }
          editable={!saving}
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: "center", gap: 4 },
  camera: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
