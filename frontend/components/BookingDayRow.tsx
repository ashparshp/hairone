import React, { useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { formatBookingDay, parseDay } from "../utils/bookingDisplay";

type BookingDayRowProps = {
  /** Dates such as "2026-12-27". */
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
  /** Open with the selected day in view, however far along it is. */
  startAtSelected?: boolean;
};

const CHIP_WIDTH = 60;
const CHIP_GAP = 10;
const GUTTER = 20;

/** Days to choose from, one chip each. The row slides to the edge of the screen. */
export function BookingDayRow({
  days,
  selected,
  onSelect,
  startAtSelected = false,
}: BookingDayRowProps) {
  const { colors } = useTheme();
  const row = useRef<ScrollView>(null);

  const showSelected = (rowWidth: number) => {
    const chipStart = GUTTER + days.indexOf(selected) * (CHIP_WIDTH + CHIP_GAP);
    const x = Math.max(0, chipStart - (rowWidth - CHIP_WIDTH) / 2);
    row.current?.scrollTo({ x, animated: false });
  };

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.days}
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
                backgroundColor: colors.buttonBackground,
                borderColor: colors.buttonBackground,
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
                { color: isSelected ? colors.buttonText : colors.textMuted },
              ]}
            >
              {date?.toLocaleDateString("en-GB", { weekday: "short" })}
            </Text>
            <Text
              style={[
                styles.date,
                { color: isSelected ? colors.buttonText : colors.text },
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
  row: { flexGrow: 0 },
  days: { paddingHorizontal: GUTTER, gap: CHIP_GAP },
  chip: {
    width: CHIP_WIDTH,
    height: 70,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  weekday: { fontSize: 13 },
  date: { fontSize: 18, fontWeight: "700", marginTop: 3 },
});
