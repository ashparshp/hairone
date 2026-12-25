import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { tick } from "../../utils/haptics";
import { Pop } from "../AnimatedViews";
import type { KitIcon, Tone } from "../ui/Kit";
import { IconTile, useToneColor } from "../ui/Kit";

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
  icon,
  title,
  note,
  noteTone = "muted",
  checked,
  disabled,
  onPress,
}: PayOptionProps) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const color = disabled ? colors.textMuted : colors.text;
  return (
    <TouchableOpacity
      activeOpacity={0.6}
      style={styles.row}
      onPress={() => {
        if (!checked) tick();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
    >
      <IconTile icon={icon} color={color} />
      <View style={styles.text}>
        <Text style={[styles.title, { color }]}>{title}</Text>
        <Text style={[styles.note, { color: toneColor(noteTone) }]}>
          {note}
        </Text>
      </View>
      <Pop
        on={checked}
        style={[
          styles.circle,
          { borderColor: checked ? colors.buttonBackground : colors.textMuted },
        ]}
      >
        {checked ? (
          <View
            style={[styles.dot, { backgroundColor: colors.buttonBackground }]}
          />
        ) : null}
      </Pop>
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
