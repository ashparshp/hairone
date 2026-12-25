import React from "react";
import { StyleSheet, View } from "react-native";
import { Check, Plus } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";

/** Round mark at the end of a row: a plus to add it, a check once it is chosen. */
export function PickMark({ picked }: { picked: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.mark,
        {
          backgroundColor: picked ? colors.buttonBackground : "transparent",
          borderColor: picked ? colors.buttonBackground : colors.borderSoft,
        },
      ]}
    >
      {picked ? (
        <Check size={16} color={colors.buttonText} strokeWidth={3} />
      ) : (
        <Plus size={16} color={colors.text} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
