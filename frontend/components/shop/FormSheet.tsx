import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Button } from "../ui/Kit";
import { BottomSheet, SheetScroll } from "../ui/Sheet";

type FormSheetProps = {
  visible: boolean;
  title: string;
  confirmLabel: string;
  busy?: boolean;
  /** Shown in the sheet, because a toast would be hidden behind it. */
  error?: string;
  remove?: {
    label: string;
    /** Asked before removing. Without it the button removes at once. */
    question?: string;
    text?: string;
    onConfirm: () => void;
  };
  onConfirm: () => void;
  onClose: () => void;
  children: React.ReactNode;
};

/** Bottom sheet with a short form. */
export function FormSheet(props: FormSheetProps) {
  const { visible, busy, onClose } = props;
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <BottomSheet visible={visible} onClose={close} style={styles.sheet}>
      <SheetBody {...props} onClose={close} />
    </BottomSheet>
  );
}

function SheetBody({
  title,
  confirmLabel,
  busy,
  error,
  remove,
  onConfirm,
  onClose,
  children,
}: FormSheetProps) {
  const { colors } = useTheme();
  // The question replaces the form: iOS does not show a second window on top.
  const [asking, setAsking] = useState(false);
  const question = asking ? remove?.question : undefined;

  return (
    <>
      <Text
        style={[styles.title, { color: colors.text }]}
        accessibilityRole="header"
      >
        {question || title}
      </Text>
      {question ? (
        <Text style={[styles.text, { color: colors.textMuted }]}>
          {remove?.text}
        </Text>
      ) : (
        <SheetScroll>
          <View style={styles.form}>{children}</View>
        </SheetScroll>
      )}
      {error ? (
        <Text
          style={[styles.error, { color: colors.statusDanger }]}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={question ? "Keep" : "Cancel"}
          kind="plain"
          onPress={question ? () => setAsking(false) : onClose}
          disabled={busy}
          style={styles.action}
        />
        {question ? (
          <Button
            label="Delete"
            kind="dangerPlain"
            onPress={remove!.onConfirm}
            busy={busy}
            style={styles.action}
          />
        ) : (
          <Button
            label={confirmLabel}
            onPress={onConfirm}
            busy={busy}
            style={styles.action}
          />
        )}
      </View>
      {remove && !question ? (
        <TouchableOpacity
          style={styles.remove}
          onPress={remove.question ? () => setAsking(true) : remove.onConfirm}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={[styles.removeText, { color: colors.statusDanger }]}>
            {remove.label}
          </Text>
        </TouchableOpacity>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 24 },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
    paddingHorizontal: 20,
  },
  text: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    paddingHorizontal: 20,
  },
  form: { gap: 18, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  error: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
    paddingHorizontal: 20,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
    paddingHorizontal: 20,
  },
  action: { flex: 1, paddingHorizontal: 12 },
  remove: {
    minHeight: 48,
    marginTop: 6,
    alignSelf: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  removeText: { fontSize: 15, fontWeight: "600" },
});
