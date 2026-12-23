import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../context/ThemeContext";

type BookingTimeGridProps = {
  times: string[];
  selected: string | null;
  onSelect: (time: string) => void;
  /** The time a visit has now. It is shown, but it is not a choice. */
  current?: string;
};

/** Start times to choose from, three in a row. */
export function BookingTimeGrid({
  times,
  selected,
  onSelect,
  current,
}: BookingTimeGridProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.grid}>
      {times.map((time, i) => {
        const isSelected = time === selected;
        const isCurrent = time === current;
        return (
          <TouchableOpacity
            key={i}
            style={[
              styles.chip,
              { backgroundColor: colors.card, borderColor: colors.border },
              isCurrent && styles.current,
              isSelected && {
                backgroundColor: colors.tint,
                borderColor: colors.tint,
              },
            ]}
            onPress={() => onSelect(time)}
            disabled={isCurrent}
            accessibilityRole="button"
            accessibilityLabel={isCurrent ? `${time}, your time now` : time}
            accessibilityState={{ selected: isSelected, disabled: isCurrent }}
          >
            <Text
              style={[
                styles.time,
                { color: isCurrent ? colors.textMuted : colors.text },
                isSelected && styles.selectedTime,
              ]}
            >
              {time}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    width: "30%",
    minHeight: 44,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  current: { backgroundColor: "transparent" },
  time: { fontSize: 14, fontWeight: "500" },
  selectedTime: { color: "black", fontWeight: "bold" },
});
