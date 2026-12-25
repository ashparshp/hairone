import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Group } from "../ui/Kit";

export function TimesLoading() {
  const { colors } = useTheme();
  return (
    <ActivityIndicator
      color={colors.textMuted}
      style={styles.loading}
      accessibilityLabel="Loading"
    />
  );
}

type TimeNoteProps = {
  text: string;
  onRetry?: () => void;
};

/** Takes the place of the times when there are none to choose. */
export function TimeNote({ text, onRetry }: TimeNoteProps) {
  const { colors } = useTheme();
  return (
    <Group>
      <View style={styles.card}>
        <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
        {onRetry ? (
          <TouchableOpacity
            style={styles.retry}
            onPress={onRetry}
            accessibilityRole="button"
          >
            <Text style={[styles.retryText, { color: colors.text }]}>
              Try again
            </Text>
          </TouchableOpacity>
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
  loading: { minHeight: 72 },
  card: { paddingHorizontal: 16, paddingVertical: 14 },
  when: { fontSize: 18, lineHeight: 24, fontWeight: "700", marginBottom: 2 },
  text: { fontSize: 14, lineHeight: 20 },
  retry: {
    minHeight: 44,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingRight: 16,
    marginBottom: -10,
  },
  retryText: {
    fontSize: 14,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
});
