import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Spacing } from "../../constants/Spacing";

type PhoneNumberFieldProps = {
  value: string;
  onChangeText: (text: string) => void;
  editable?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
};

export default function PhoneNumberField({
  value,
  onChangeText,
  editable = true,
  autoFocus = false,
  onSubmitEditing,
}: PhoneNumberFieldProps) {
  const { colors, theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const isDark = theme === "dark";

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? colors.surfaceSoft : "#F3F4F6",
          borderColor: focused ? colors.tint : "transparent",
        },
      ]}
    >
      <View
        style={[
          styles.prefixWrap,
          {
            backgroundColor: isDark ? colors.card : "#E5E7EB",
          },
        ]}
      >
        <Text style={[styles.prefix, { color: colors.text }]}>+91</Text>
      </View>
      <TextInput
        style={[styles.input, { color: colors.text }]}
        placeholder="Enter mobile number"
        placeholderTextColor={colors.textMuted}
        keyboardType="phone-pad"
        value={value}
        onChangeText={onChangeText}
        maxLength={13}
        editable={editable}
        autoFocus={autoFocus}
        returnKeyType="done"
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        textContentType="telephoneNumber"
        autoComplete="tel"
        accessibilityLabel="Mobile number"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1.5,
    minHeight: 56,
    overflow: "hidden",
  },
  prefixWrap: {
    paddingHorizontal: Spacing.lg,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  prefix: {
    fontSize: 16,
    fontWeight: "700",
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
});
