import React, { useEffect, useRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { EASE_OUT } from "../AnimatedViews";
import { Button, once, webNoOutline } from "./Kit";

const SHEET_OUT = 220;

/** For what changes the page behind a sheet: first the sheet goes, then the page. */
export const afterSheet = (action: () => void) => {
  setTimeout(action, SHEET_OUT);
};

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

/**
 * The panel every pop-up of the app comes in, in the colour of a page, so
 * fields and groups stand out on it. It stays above the keyboard.
 */
export function BottomSheet({
  visible,
  onClose,
  style,
  children,
}: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const height = useSharedValue(640);
  const shown = useSharedValue(0);

  // The dark behind it fades with the Modal, while the panel itself moves.
  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, {
      duration: visible ? 320 : SHEET_OUT,
      easing: EASE_OUT,
    });
  }, [visible, shown]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * height.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.fill, { paddingTop: insets.top + 24 }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          style={[styles.scrim, webNoOutline]}
          // The second half of a double tap must not close it again.
          onPress={once(onClose)}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <Animated.View
          onLayout={(e) => {
            height.value = e.nativeEvent.layout.height;
          }}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12) + 12,
            },
            style,
            motion,
          ]}
          accessibilityViewIsModal
        >
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The part of a sheet that scrolls, with the field in use kept in view. */
export function SheetScroll({ children }: { children: React.ReactNode }) {
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);

  // The sheet gets shorter when the keyboard opens, so the field in use may
  // end up below the visible part.
  useEffect(() => {
    const opened = Keyboard.addListener("keyboardDidShow", () => {
      if (!content.current) return;
      TextInput.State.currentlyFocusedInput()?.measureLayout(
        content.current,
        (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 48) }),
      );
    });
    return () => opened.remove();
  }, []);

  return (
    <ScrollView
      ref={scroll}
      style={styles.scroll}
      keyboardShouldPersistTaps="handled"
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      <View ref={content} collapsable={false}>
        {children}
      </View>
    </ScrollView>
  );
}

type SheetProps = {
  visible: boolean;
  title: string;
  text?: string;
  children?: React.ReactNode;
  /** Shown above the buttons, because a toast would be hidden behind the sheet. */
  error?: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Bottom sheet for a short form or a question, with its two buttons in view. */
export function Sheet({
  visible,
  title,
  text,
  children,
  error,
  confirmLabel,
  cancelLabel = "Cancel",
  busy,
  disabled,
  onConfirm,
  onClose,
}: SheetProps) {
  const { colors } = useTheme();
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <BottomSheet visible={visible} onClose={close} style={styles.dialog}>
      <SheetScroll>
        <View style={styles.content}>
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {text ? (
            <Text style={[styles.text, { color: colors.textMuted }]}>
              {text}
            </Text>
          ) : null}
          {children ? <View style={styles.body}>{children}</View> : null}
        </View>
      </SheetScroll>
      {error ? (
        <Text
          style={[styles.error, { color: colors.statusDanger }]}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={cancelLabel}
          kind="outline"
          onPress={close}
          disabled={busy}
          style={styles.action}
        />
        <Button
          label={confirmLabel}
          onPress={onConfirm}
          busy={busy}
          disabled={disabled}
          style={styles.action}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    width: "100%",
    maxWidth: 560,
    flexShrink: 1,
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    // The line shows in dark mode, where the page behind is just as dark.
    borderTopWidth: 1,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  dialog: { paddingTop: 26 },
  content: { paddingHorizontal: 20 },
  title: { fontSize: 22, fontWeight: "700", letterSpacing: -0.3 },
  text: { fontSize: 15, lineHeight: 22, marginTop: 8 },
  body: { marginTop: 18, gap: 18 },
  error: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
    paddingHorizontal: 20,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
    paddingHorizontal: 20,
  },
  action: { flex: 1, paddingHorizontal: 6 },
});
