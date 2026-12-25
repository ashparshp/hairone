import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { tick } from "../utils/haptics";
import { Press } from "./ui/Press";

type BookingTimeGridProps = {
  times: string[];
  selected: string | null;
  onSelect: (time: string) => void;
  /** The time a visit has now. It is shown, but it is not a choice. */
  current?: string;
};

export const TIME_GAP = 10;
export const TIME_HEIGHT = 46;

const PARTS = [
  { name: "Morning", from: "00:00", until: "12:00" },
  { name: "Afternoon", from: "12:00", until: "17:00" },
  { name: "Evening", from: "17:00", until: "24:00" },
];

/** Start times to choose from, three in a row, by part of the day. */
export function BookingTimeGrid({
  times,
  selected,
  onSelect,
  current,
}: BookingTimeGridProps) {
  const { colors } = useTheme();

  const renderTime = (time: string) => {
    const isSelected = time === selected;
    const isCurrent = time === current;
    return (
      <View key={time} style={styles.cell}>
        <Press
          scaleTo={0.94}
          style={[
            styles.chip,
            { backgroundColor: colors.card, borderColor: colors.border },
            isCurrent && styles.current,
            isSelected && {
              backgroundColor: colors.buttonBackground,
              borderColor: colors.buttonBackground,
            },
          ]}
          onPress={() => {
            if (!isSelected) tick();
            onSelect(time);
          }}
          disabled={isCurrent}
          accessibilityRole="button"
          accessibilityLabel={isCurrent ? `${time}, your time now` : time}
          accessibilityState={{ selected: isSelected, disabled: isCurrent }}
        >
          <Text
            style={[
              styles.time,
              {
                color: isSelected
                  ? colors.buttonText
                  : isCurrent
                    ? colors.textMuted
                    : colors.text,
              },
              isCurrent && styles.crossed,
            ]}
          >
            {time}
          </Text>
        </Press>
      </View>
    );
  };

  return (
    <View style={styles.parts}>
      {PARTS.map(({ name, from, until }) => {
        const inPart = times.filter((time) => time >= from && time < until);
        if (inPart.length === 0) return null;
        return (
          <View key={name}>
            <Text style={[styles.part, { color: colors.textMuted }]}>
              {name}
            </Text>
            <View style={styles.grid}>{inPart.map(renderTime)}</View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { gap: 16 },
  part: { fontSize: 13, marginHorizontal: 20, marginBottom: 8 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 20 - TIME_GAP / 2,
    marginVertical: -TIME_GAP / 2,
  },
  cell: { width: "33.333%", padding: TIME_GAP / 2 },
  chip: {
    minHeight: TIME_HEIGHT,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  current: { backgroundColor: "transparent" },
  time: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  crossed: { textDecorationLine: "line-through" },
});
