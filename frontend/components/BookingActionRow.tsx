import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { Spacing } from "../constants/Spacing";
import { once, PRESSED } from "./ui/Kit";

export type BookingAction = {
  label: string;
  /** Read aloud when the label is too short to say it all. */
  accessibilityLabel?: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  onPress: () => void;
};

/** Equal-width actions along the bottom edge of a booking card. */
export function BookingActionRow({ actions }: { actions: BookingAction[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: colors.border }]}>
      {actions.map(
        ({ label, accessibilityLabel, icon: Icon, onPress }, index) => (
          <TouchableOpacity
            key={label}
            style={[
              styles.action,
              index > 0 && {
                borderLeftWidth: 1,
                borderLeftColor: colors.border,
              },
            ]}
            onPress={once(onPress)}
            activeOpacity={PRESSED}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel || label}
          >
            <Icon size={18} color={colors.text} />
            <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
          </TouchableOpacity>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", borderTopWidth: 1 },
  action: {
    flex: 1,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: Spacing.sm,
  },
  label: { fontSize: 14, fontWeight: "600" },
});
