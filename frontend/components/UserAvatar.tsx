import React, { useState, useEffect } from "react";
import { View, Image, Text, StyleSheet, ViewStyle } from "react-native";
import { useTheme } from "../context/ThemeContext";

interface UserAvatarProps {
  uri?: string | null;
  name?: string;
  size?: number;
  borderRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  style?: ViewStyle;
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
  const initials = getInitials(trimmedName);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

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
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: radius }}
          onError={() => setFailed(true)}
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
