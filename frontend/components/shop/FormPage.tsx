import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { Header, Screen } from "../ui/Kit";

type FormPageProps = {
  title: string;
  onBack: () => void;
  /** Stays in place above the scrolling part, for example tabs. */
  top?: React.ReactNode;
  /** The main button. It stays in view and moves up with the keyboard. */
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function FormPage({
  title,
  onBack,
  top,
  footer,
  children,
}: FormPageProps) {
  return (
    <Screen>
      <Header title={title} onBack={onBack} />
      {top}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer ? <PageFooter>{footer}</PageFooter> : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

export function PageFooter({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.footer,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 14),
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingTop: 4, paddingBottom: 32 },
  footer: { borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 14 },
});
