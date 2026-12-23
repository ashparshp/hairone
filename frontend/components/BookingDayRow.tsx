import React, { useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { formatBookingDay, parseDay } from "../utils/bookingDisplay";

type BookingDayRowProps = {
  /** Dates such as "2026-12-27". */
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
  style?: StyleProp<ViewStyle>;
  /** Side padding of the screen. The row then slides under it to the edge. */
  gutter?: number;
  /** Open with the selected day in view, however far along it is. */
  startAtSelected?: boolean;
};

const CHIP_WIDTH = 60;
const CHIP_GAP = 12;

/** Days to choose from, one chip each. */
export function BookingDayRow({
  days,
  selected,
  onSelect,
  style,
  gutter = 0,
  startAtSelected = false,
}: BookingDayRowProps) {
  const { colors } = useTheme();
  const row = useRef<ScrollView>(null);

  const showSelected = (rowWidth: number) => {
    const chipStart = gutter + days.indexOf(selected) * (CHIP_WIDTH + CHIP_GAP);
    const x = Math.max(0, chipStart - (rowWidth - CHIP_WIDTH) / 2);
    row.current?.scrollTo({ x, animated: false });
  };

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ marginHorizontal: -gutter }, style]}
      contentContainerStyle={{ paddingHorizontal: gutter }}
      onLayout={
        startAtSelected
          ? (e) => showSelected(e.nativeEvent.layout.width)
          : undefined
      }
    >
      {days.map((day) => {
        const date = parseDay(day);
        const isSelected = day === selected;
        return (
          <TouchableOpacity
            key={day}
            style={[
              styles.chip,
              { backgroundColor: colors.card, borderColor: colors.border },
              isSelected && {
                backgroundColor: colors.tint,
                borderColor: colors.tint,
              },
            ]}
            onPress={() => onSelect(day)}
            accessibilityRole="button"
            accessibilityLabel={formatBookingDay(day)}
            accessibilityState={{ selected: isSelected }}
          >
            <Text
              style={[
                styles.weekday,
                { color: colors.textMuted },
                isSelected && styles.onTint,
              ]}
            >
              {date?.toLocaleDateString("en-US", { weekday: "short" })}
            </Text>
            <Text
              style={[
                styles.date,
                { color: colors.text },
                isSelected && styles.onTint,
              ]}
            >
              {date?.getDate()}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    width: CHIP_WIDTH,
    height: 70,
    borderRadius: 12,
    marginRight: CHIP_GAP,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  weekday: { fontSize: 12, textTransform: "uppercase" },
  date: { fontSize: 20, fontWeight: "bold", marginTop: 4 },
  onTint: { color: "black" },
});
