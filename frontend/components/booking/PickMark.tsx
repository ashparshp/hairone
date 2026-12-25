import React from "react";
import { StyleSheet } from "react-native";
import { Check, Plus } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { Pop } from "../AnimatedViews";

/** Round mark at the end of a row: a plus to add it, a check once it is chosen. */
export function PickMark({ picked }: { picked: boolean }) {
  const { colors } = useTheme();
  return (
    <Pop
      on={picked}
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
    </Pop>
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
