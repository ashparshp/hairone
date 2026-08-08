import React, { useState, useEffect } from "react";
import { View, Image, Text, StyleSheet, ViewStyle } from "react-native";
import { useTheme } from "../context/ThemeContext";

interface UserAvatarProps {
  uri?: string | null;
  name?: string;
  seed?: string;
  gender?: "male" | "female" | "other" | string | null;
  size?: number;
  borderRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  style?: ViewStyle;
}

function getGeneratedAvatarUri(
  seed: string,
  size: number,
  isDark: boolean,
  gender?: string | null,
) {
  const backgroundColor = isDark ? "334155" : "e2e8f0";
  const pixelSize = Math.max(64, Math.round(size * 3));

  // lorelei is feminine-only — pick a style that matches gender
  let collection = "notionists";
  if (gender === "female") collection = "lorelei";
  else if (gender === "male") collection = "adventurer";

  return `https://api.dicebear.com/9.x/${collection}/png?seed=${encodeURIComponent(seed)}&size=${pixelSize}&backgroundColor=${backgroundColor}`;
}

function getInitials(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function UserAvatar({
  uri,
  name,
  seed,
  gender,
  size = 40,
  borderRadius,
  borderWidth = 0,
  borderColor,
  style,
}: UserAvatarProps) {
  const { colors, theme } = useTheme();
  const isDark = theme === "dark";
  const radius = borderRadius ?? size / 2;
  const trimmedName = name?.trim() || "";
  const avatarSeed = seed || trimmedName;
  const initials = getInitials(trimmedName);
  const showGenerated = Boolean(uri || avatarSeed);
  const generatedUri = avatarSeed
    ? getGeneratedAvatarUri(avatarSeed, size, isDark, gender)
    : null;
  const [imageUri, setImageUri] = useState(uri || generatedUri);

  useEffect(() => {
    setImageUri(uri || generatedUri);
  }, [uri, generatedUri]);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth,
          borderColor,
          backgroundColor: isDark ? "#334155" : "#e2e8f0",
        },
        style,
      ]}
    >
      {imageUri && showGenerated ? (
        <Image
          source={{ uri: imageUri }}
          style={{ width: size, height: size, borderRadius: radius }}
          onError={() => {
            if (generatedUri && imageUri !== generatedUri) {
              setImageUri(generatedUri);
            } else {
              setImageUri(null);
            }
          }}
        />
      ) : (
        <Text
          style={[
            styles.initials,
            {
              color: colors.textMuted,
              fontSize: size * (initials ? 0.34 : 0.28),
            },
          ]}
        >
          {initials || "?"}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  initials: {
    fontWeight: "700",
  },
});
