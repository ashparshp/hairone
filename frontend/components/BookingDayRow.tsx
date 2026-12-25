import React, { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { formatBookingDay, parseDay } from "../utils/bookingDisplay";
import { tick } from "../utils/haptics";
import { Press } from "./ui/Press";

type BookingDayRowProps = {
  /** Dates such as "2026-12-27". */
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
};

const CHIP_WIDTH = 60;
const CHIP_GAP = 10;
const GUTTER = 20;

/** Days to choose from, one chip each. The row slides to the edge of the screen. */
export function BookingDayRow({
  days,
  selected,
  onSelect,
}: BookingDayRowProps) {
  const { colors } = useTheme();
  const row = useRef<ScrollView>(null);

  const rowWidth = useRef(0);

  const showSelected = (animated: boolean) => {
    const chipStart = GUTTER + days.indexOf(selected) * (CHIP_WIDTH + CHIP_GAP);
    const x = Math.max(0, chipStart - (rowWidth.current - CHIP_WIDTH) / 2);
    row.current?.scrollTo({ x, animated });
  };

  useEffect(() => {
    if (rowWidth.current) showSelected(true);
  }, [selected]);

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.days}
      onLayout={(e) => {
        rowWidth.current = e.nativeEvent.layout.width;
        showSelected(false);
      }}
    >
      {days.map((day) => {
        const date = parseDay(day);
        const isSelected = day === selected;
        return (
          <Press
            scaleTo={0.94}
            key={day}
            style={[
              styles.chip,
              { backgroundColor: colors.card, borderColor: colors.border },
              isSelected && {
                backgroundColor: colors.buttonBackground,
                borderColor: colors.buttonBackground,
              },
            ]}
            onPress={() => {
              if (!isSelected) tick();
              onSelect(day);
            }}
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
          </Press>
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
