import React from "react";
import { StyleSheet, View } from "react-native";
import { Field } from "../ui/Kit";
import { readTime, TIME_HELP, typeTime } from "./time";

type TimeFieldsProps = {
  labels: [string, string];
  start: string;
  end: string;
  onStart: (time: string) => void;
  onEnd: (time: string) => void;
  /** Shown in an empty field. */
  hints?: [string, string];
  errors?: [string | undefined, string | undefined];
};

/** A start and an end next to each other. */
export function TimeFields({
  labels,
  start,
  end,
  onStart,
  onEnd,
  hints = ["10:00", "20:00"],
  errors,
}: TimeFieldsProps) {
  const field = (
    index: 0 | 1,
    value: string,
    onChange: (time: string) => void,
  ) => (
    <Field
      containerStyle={styles.field}
      label={labels[index]}
      value={value}
      onChangeText={(text) => onChange(typeTime(text))}
      onBlur={() => onChange(readTime(value) ?? value)}
      placeholder={hints[index]}
      keyboardType="number-pad"
      selectTextOnFocus
      error={
        errors?.[index] ||
        (value.length > 3 && readTime(value) === null ? TIME_HELP : undefined)
      }
    />
  );
  return (
    <View style={styles.row}>
      {field(0, start, onStart)}
      {field(1, end, onEnd)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  field: { flex: 1, minWidth: 0 },
});
