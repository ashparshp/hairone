import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";

/** Square photos, two in a row, from edge to edge of the page. */
export function PhotoGrid({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.grid}>
      {React.Children.map(children, (photo) => (
        <View style={styles.cell}>
          <View style={[styles.photo, { borderColor: colors.border }]}>
            {photo}
          </View>
        </View>
      ))}
    </View>
  );
}

const GAP = 12;

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 20 - GAP / 2,
    marginTop: -GAP / 2,
  },
  cell: { width: "50%", padding: GAP / 2 },
  photo: {
    aspectRatio: 1,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
});
