import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { X } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { BottomSheet, SheetScroll } from "../ui/Sheet";

type OwnerSheetProps = {
  visible: boolean;
  title: string;
  text?: string;
  /** Shown above the buttons: a toast would be hidden behind the sheet. */
  error?: string;
  children?: React.ReactNode;
  /** Buttons that stay in view while the rest scrolls. */
  footer?: React.ReactNode;
  onClose: () => void;
};

/**
 * Bottom sheet of the owner's screens, in the colour of a page. The content brings its own side
 * padding of 20, so groups, chips and segments of the Kit fit in directly.
 */
export function OwnerSheet({
  visible,
  title,
  text,
  error,
  children,
  footer,
  onClose,
}: OwnerSheetProps) {
  const { colors } = useTheme();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      style={[styles.sheet, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <Text
          style={[styles.title, { color: colors.text }]}
          numberOfLines={3}
          accessibilityRole="header"
        >
          {title}
        </Text>
        <TouchableOpacity
          style={styles.close}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <X size={22} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
      <SheetScroll>
        {text ? (
          <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
        ) : null}
        {children}
      </SheetScroll>
      {error ? (
        <Text
          style={[styles.error, { color: colors.statusDanger }]}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 14 },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingLeft: 20,
    paddingRight: 8,
  },
  title: {
    flex: 1,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.3,
    paddingVertical: 8,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { fontSize: 15, lineHeight: 21, paddingHorizontal: 20 },
  error: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  footer: { gap: 10, paddingHorizontal: 20, paddingTop: 18 },
});
