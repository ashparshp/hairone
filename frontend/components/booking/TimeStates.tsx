import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { TIME_GAP, TIME_HEIGHT } from "../BookingTimeGrid";
import { Button, Group, Pulse } from "../ui/Kit";

/** Holds the place of the times, so the page does not jump when they come. */
export function TimesLoading() {
  return (
    <View accessibilityLabel="Loading">
      <Pulse style={styles.loadingPart} />
      <View style={styles.loading}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <View key={i} style={styles.loadingCell}>
            <Pulse style={styles.loadingTime} />
          </View>
        ))}
      </View>
    </View>
  );
}

type TimeNoteProps = {
  text: string;
  action?: string;
  onAction?: () => void;
};

/** Takes the place of the times when there are none to choose. */
export function TimeNote({ text, action, onAction }: TimeNoteProps) {
  const { colors } = useTheme();
  return (
    <Group>
      <View style={styles.card}>
        <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
        {action && onAction ? (
          <Button
            label={action}
            kind="plain"
            size="small"
            onPress={onAction}
            style={styles.retry}
          />
        ) : null}
      </View>
    </Group>
  );
}

/** The time the customer gets. It is news, not something to press. */
export function EarliestTime({ when, note }: { when: string; note: string }) {
  const { colors } = useTheme();
  return (
    <Group>
      <View style={styles.card}>
        <Text style={[styles.when, { color: colors.text }]}>{when}</Text>
        <Text style={[styles.text, { color: colors.textMuted }]}>{note}</Text>
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  loading: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 20 - TIME_GAP / 2,
    marginVertical: -TIME_GAP / 2,
  },
  loadingPart: {
    width: 58,
    height: 11,
    borderRadius: 6,
    marginLeft: 20,
    marginTop: 3,
    marginBottom: 10,
  },
  loadingCell: { width: "33.333%", padding: TIME_GAP / 2 },
  loadingTime: { height: TIME_HEIGHT, borderRadius: 14 },
  card: { paddingHorizontal: 16, paddingVertical: 14 },
  when: { fontSize: 18, lineHeight: 24, fontWeight: "700", marginBottom: 2 },
  text: { fontSize: 14, lineHeight: 20 },
  retry: { alignSelf: "flex-start", marginTop: 12 },
});
