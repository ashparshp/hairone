import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatBookingDay } from "../../utils/bookingDisplay";
import { getIndiaDay } from "../../utils/date";
import { PRESSED } from "../ui/Kit";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const monthOf = (day: string) => day.slice(0, 7);
const firstOf = (month: string) => new Date(`${month}-01T00:00:00Z`);
const moveMonth = (month: string, by: number) => {
  const date = firstOf(month);
  date.setUTCMonth(date.getUTCMonth() + by);
  return monthOf(date.toISOString());
};

/** The days of a month in weeks from Monday, with gaps before the first one. */
const listWeeks = (month: string) => {
  const first = firstOf(month);
  const gaps = (first.getUTCDay() + 6) % 7;
  const count = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const days = Array.from({ length: gaps + count }, (_, i) =>
    i < gaps ? "" : `${month}-${String(i - gaps + 1).padStart(2, "0")}`,
  );
  return Array.from({ length: Math.ceil(days.length / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, i) => days[week * 7 + i] || ""),
  );
};

type MonthPickerProps = {
  /** "2026-12-27", or empty when nothing is chosen yet. */
  value: string;
  onChange: (day: string) => void;
  /** Days that have an entry already. */
  taken?: string[];
  /** Also days before today can be chosen. */
  allowPast?: boolean;
};

/** Choose one day, from today on unless the past is allowed. */
export function MonthPicker({
  value,
  onChange,
  taken = [],
  allowPast = false,
}: MonthPickerProps) {
  const { colors } = useTheme();
  const today = getIndiaDay();
  const [month, setMonth] = useState(monthOf(value || today));
  const atStart = !allowPast && month <= monthOf(today);
  const label = firstOf(month).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <View>
      <View style={styles.top}>
        <Text style={[styles.month, { color: colors.text }]}>{label}</Text>
        <TouchableOpacity
          style={styles.arrow}
          onPress={() => setMonth(moveMonth(month, -1))}
          disabled={atStart}
          activeOpacity={PRESSED}
          accessibilityRole="button"
          accessibilityLabel="Earlier month"
        >
          <ChevronLeft
            size={22}
            color={atStart ? colors.iconInactive : colors.text}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.arrow}
          onPress={() => setMonth(moveMonth(month, 1))}
          activeOpacity={PRESSED}
          accessibilityRole="button"
          accessibilityLabel="Later month"
        >
          <ChevronRight size={22} color={colors.text} />
        </TouchableOpacity>
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((day, i) => (
          <Text
            key={i}
            style={[styles.weekday, { color: colors.textMuted }]}
            maxFontSizeMultiplier={1.4}
          >
            {day}
          </Text>
        ))}
      </View>
      {listWeeks(month).map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const chosen = day === value;
            const off = (!allowPast && day < today) || taken.includes(day);
            return (
              <TouchableOpacity
                key={i}
                style={styles.cell}
                onPress={() => onChange(day)}
                disabled={off}
                activeOpacity={PRESSED}
                accessibilityRole="button"
                accessibilityLabel={formatBookingDay(day)}
                accessibilityState={{ selected: chosen, disabled: off }}
              >
                <View
                  style={[
                    styles.day,
                    chosen && { backgroundColor: colors.buttonBackground },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      {
                        color: chosen
                          ? colors.buttonText
                          : off
                            ? colors.textMuted
                            : colors.text,
                      },
                      (chosen || day === today) && styles.strong,
                      off && day >= today && styles.taken,
                    ]}
                    maxFontSizeMultiplier={1.4}
                  >
                    {Number(day.slice(8))}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", marginRight: -8 },
  month: { flex: 1, fontSize: 16, fontWeight: "600" },
  arrow: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  week: { flexDirection: "row", marginHorizontal: -6 },
  weekday: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    paddingVertical: 6,
  },
  cell: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  day: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: { fontSize: 15, fontVariant: ["tabular-nums"] },
  strong: { fontWeight: "700" },
  taken: { textDecorationLine: "line-through" },
});
