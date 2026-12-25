import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Field } from "../ui/Kit";

type PhoneNumberFieldProps = {
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  editable?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
};

export default function PhoneNumberField({
  value,
  onChangeText,
  error,
  editable = true,
  autoFocus = false,
  onSubmitEditing,
}: PhoneNumberFieldProps) {
  const { colors } = useTheme();

  return (
    <Field
      label="Mobile number"
      error={error}
      left={
        <View style={styles.left}>
          <Text style={[styles.prefix, { color: colors.text }]}>+91</Text>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>
      }
      placeholder="10-digit number"
      keyboardType="phone-pad"
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      autoFocus={autoFocus}
      returnKeyType="done"
      onSubmitEditing={onSubmitEditing}
      textContentType="telephoneNumber"
      autoComplete="tel"
    />
  );
}

const styles = StyleSheet.create({
  left: { flexDirection: "row", alignItems: "center", gap: 12, marginRight: 2 },
  prefix: { fontSize: 16, fontWeight: "600" },
  line: { width: 1, height: 22 },
});
