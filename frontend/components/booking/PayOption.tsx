import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import type { KitIcon, Tone } from "../ui/Kit";
import { useToneColor } from "../ui/Kit";

type PayOptionProps = {
  icon: KitIcon;
  title: string;
  note: string;
  noteTone?: Tone;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** One way to pay, as a row inside a Group. */
export function PayOption({
  icon: Icon,
  title,
  note,
  noteTone = "muted",
  checked,
  disabled,
  onPress,
}: PayOptionProps) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  return (
    <TouchableOpacity
      activeOpacity={0.6}
      style={[styles.row, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
    >
      <Icon size={20} color={colors.text} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.note, { color: toneColor(noteTone) }]}>
          {note}
        </Text>
      </View>
      <View
        style={[
          styles.circle,
          { borderColor: checked ? colors.buttonBackground : colors.borderSoft },
        ]}
      >
        {checked ? (
          <View
            style={[styles.dot, { backgroundColor: colors.buttonBackground }]}
          />
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  disabled: { opacity: 0.5 },
  text: { flex: 1 },
  title: { fontSize: 16, fontWeight: "600" },
  note: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
