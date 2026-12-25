import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Spacing } from "../../constants/Spacing";
import { AppSwitch, type KitIcon } from "../ui/Kit";

type SwitchRowProps = {
  title: string;
  text?: string;
  icon?: KitIcon;
  value: boolean;
  onChange: (value: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

/** The whole row is the switch, so it is easy to hit. */
export function SwitchRow({
  title,
  text,
  icon: Icon,
  value,
  onChange,
  style,
}: SwitchRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      style={[styles.row, style]}
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      aria-checked={value}
      accessibilityLabel={title}
      accessibilityHint={text}
    >
      {Icon ? <Icon size={20} color={colors.text} /> : null}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {text ? (
          <Text style={[styles.sub, { color: colors.textMuted }]}>{text}</Text>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppSwitch label={title} value={value} onChange={onChange} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: 60,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
  },
  text: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: "600" },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
});
