import React, { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";

type OtpCodeInputProps = {
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  editable?: boolean;
  length?: number;
  autoFocus?: boolean;
};

export default function OtpCodeInput({
  value,
  onChangeText,
  error,
  editable = true,
  length = 4,
  autoFocus = true,
}: OtpCodeInputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const boxes = Array.from({ length }, (_, i) => i);

  useEffect(() => {
    if (!autoFocus) return;
    const id = setTimeout(() => inputRef.current?.focus(), 200);
    return () => clearTimeout(id);
  }, [autoFocus]);

  // The field is locked while a code is checked, which takes the focus away.
  useEffect(() => {
    if (error && editable) inputRef.current?.focus();
  }, [error, editable]);

  return (
    <View style={styles.wrap}>
      <TextInput
        ref={inputRef}
        style={styles.hiddenInput}
        keyboardType="number-pad"
        value={value}
        onChangeText={(text) => {
          onChangeText(text.replace(/[^0-9]/g, "").slice(0, length));
        }}
        maxLength={length}
        editable={editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        caretHidden
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        accessibilityLabel={`${length}-digit code`}
      />

      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={styles.boxesRow}
        accessible={false}
      >
        {boxes.map((i) => {
          const active = focused && value.length === i;
          return (
            <View
              key={i}
              style={[
                styles.box,
                {
                  backgroundColor: colors.card,
                  borderColor: active
                    ? colors.text
                    : error
                      ? colors.statusDanger
                      : colors.border,
                },
              ]}
            >
              <Text style={[styles.digit, { color: colors.text }]}>
                {value[i] || ""}
              </Text>
            </View>
          );
        })}
      </Pressable>
      {error ? (
        <Text
          style={[styles.error, { color: colors.statusDanger }]}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
  },
  hiddenInput: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
  },
  boxesRow: {
    flexDirection: "row",
    gap: 12,
  },
  box: {
    flex: 1,
    height: 60,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontSize: 13, lineHeight: 18, marginTop: 8 },
  digit: {
    fontSize: 22,
    fontWeight: "700",
  },
});
