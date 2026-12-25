import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import {
  useNavigation,
  usePreventRemove,
  type NavigationAction,
} from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import { BottomBar, Header, Screen } from "../ui/Kit";
import { Sheet } from "../ui/Sheet";

type FormPageProps = {
  title: string;
  onBack: () => void;
  /** Something was changed and not saved: leaving asks first. */
  dirty?: boolean;
  /** To bring the first fields into view when one of them is wrong. */
  scroll?: React.RefObject<ScrollView | null>;
  /** Stays in place above the scrolling part, for example tabs. */
  top?: React.ReactNode;
  /** The main button. It stays in view and moves up with the keyboard. */
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function FormPage({
  title,
  onBack,
  dirty = false,
  scroll,
  top,
  footer,
  children,
}: FormPageProps) {
  const navigation = useNavigation();
  const { user } = useAuth();
  const [leaving, setLeaving] = useState<NavigationAction | null>(null);
  // Also catches the back button of Android and the swipe on iPhones. Logging
  // out goes on without the question.
  usePreventRemove(dirty && Boolean(user), ({ data }) =>
    setLeaving(data.action),
  );

  const leave = () => {
    setLeaving(null);
    if (leaving) navigation.dispatch(leaving);
  };

  return (
    <Screen>
      <Header title={title} onBack={onBack} />
      {top}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scroll}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer ? <BottomBar>{footer}</BottomBar> : null}
      </KeyboardAvoidingView>
      <Sheet
        visible={Boolean(leaving)}
        title="Leave without saving?"
        text="Your changes will be lost."
        cancelLabel="Keep editing"
        confirmLabel="Leave"
        onConfirm={leave}
        onClose={() => setLeaving(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingTop: 4, paddingBottom: 32 },
});
