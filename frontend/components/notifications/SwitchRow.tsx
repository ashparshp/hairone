import React from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Spacing } from "../../constants/Spacing";

type SwitchRowProps = {
  title: string;
  text: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

/** The whole row is the switch, so it is easy to hit. */
export function SwitchRow({ title, text, value, onChange }: SwitchRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      style={styles.row}
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      aria-checked={value}
      accessibilityLabel={title}
      accessibilityHint={text}
    >
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>{text}</Text>
      </View>
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          value={value}
          trackColor={{
            false: colors.surfaceStrong,
            true: colors.statusSuccess,
          }}
          thumbColor="#ffffff"
          // The browser has its own name for the colour when it is on.
          {...{ activeThumbColor: "#ffffff" }}
          tabIndex={-1}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
    minHeight: 64,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
  },
  text: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: "600" },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
});
