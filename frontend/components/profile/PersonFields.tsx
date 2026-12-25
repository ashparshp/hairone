import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { Chip, Field } from "../ui/Kit";

const GENDERS = [
  { key: "male", label: "Male" },
  { key: "female", label: "Female" },
  { key: "other", label: "Other" },
];

export type Person = { name: string; email: string; gender: string };

export const getPersonErrors = ({ name, email }: Person) => ({
  name: name.trim() ? undefined : "Please enter your name",
  email:
    !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? undefined
      : "Please enter a valid email",
});

type PersonFieldsProps = {
  person: Person;
  onChange: (person: Person) => void;
  showErrors: boolean;
};

/** Name, email and gender, the same for a new profile and an old one. */
export function PersonFields({
  person,
  onChange,
  showErrors,
}: PersonFieldsProps) {
  const { colors } = useTheme();
  const errors = showErrors ? getPersonErrors(person) : null;
  return (
    <View style={styles.fields}>
      <Field
        label="Name"
        value={person.name}
        onChangeText={(name) => onChange({ ...person, name })}
        error={errors?.name}
        placeholder="Your full name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        maxLength={80}
      />
      <Field
        label="Email (optional)"
        value={person.email}
        onChangeText={(email) => onChange({ ...person, email })}
        error={errors?.email}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
      />
      <View>
        <Text style={[styles.label, { color: colors.text }]}>
          Gender (optional)
        </Text>
        <View style={styles.chips}>
          {GENDERS.map(({ key, label }) => (
            <Chip
              key={key}
              label={label}
              active={person.gender === key}
              onPress={() => onChange({ ...person, gender: key })}
              style={styles.chip}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 18 },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  chips: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, paddingHorizontal: 8 },
});
