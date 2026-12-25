import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Star } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatRating } from "./shopText";

/** Gold star with the rating, or "New" while there is none. */
export function Rating({
  rating,
  count,
}: {
  rating?: number | string | null;
  count?: number;
}) {
  const { colors } = useTheme();
  const text = formatRating(rating);
  if (!text) {
    return <Text style={[styles.count, { color: colors.textMuted }]}>New</Text>;
  }
  return (
    <View style={styles.row}>
      <Star size={14} color={colors.ratingStar} fill={colors.ratingStar} />
      <Text style={[styles.text, { color: colors.text }]}>{text}</Text>
      {count ? (
        <Text style={[styles.count, { color: colors.textMuted }]}>
          ({count})
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  text: { fontSize: 14, fontWeight: "600" },
  count: { fontSize: 14 },
});
