import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Button } from "./Kit";

type NotLoadedProps = {
  text: string;
  onRetry: () => void;
  /** outline on the page or a sheet, plain on a card. */
  kind?: "plain" | "outline";
};

/** When only one part of a page did not load. */
export function NotLoaded({ text, onRetry, kind = "plain" }: NotLoadedProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
      <Button label="Try again" size="small" kind={kind} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
});
