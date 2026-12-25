import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { AppSwitch, Row, webNoOutline } from "../ui/Kit";

type NumberRowProps = {
  title: string;
  text: string;
  unit: string;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
};

export function NumberRow({
  title,
  text,
  unit,
  value,
  onChange,
  placeholder,
}: NumberRowProps) {
  const { colors } = useTheme();
  return (
    <Row
      title={title}
      subtitle={text}
      right={
        <View
          style={[
            styles.number,
            {
              backgroundColor: colors.background,
              borderColor: colors.borderSoft,
            },
          ]}
        >
          <TextInput
            style={[styles.numberInput, webNoOutline, { color: colors.text }]}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            selectTextOnFocus
            maxLength={5}
            accessibilityLabel={title}
          />
          <Text style={[styles.unit, { color: colors.textMuted }]}>{unit}</Text>
        </View>
      }
    />
  );
}

type SwitchRowProps = {
  title: string;
  text?: string;
  value: boolean;
  onChange: (value: boolean) => void;
};

export function SwitchRow({ title, text, value, onChange }: SwitchRowProps) {
  return (
    <Row
      title={title}
      subtitle={text}
      right={<AppSwitch value={value} onChange={onChange} label={title} />}
    />
  );
}

type EditRowProps = {
  title: string;
  text?: string;
  value?: string;
  /** Crossed out in front of the value, for example the price without a combo. */
  oldValue?: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  switchLabel: string;
  onEdit?: () => void;
};

/** Tapping the text edits, the switch next to it turns the item on or off. */
export function EditRow({
  title,
  text,
  value,
  oldValue,
  on,
  onToggle,
  switchLabel,
  onEdit,
}: EditRowProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.edit}>
      <TouchableOpacity
        style={styles.editMain}
        onPress={onEdit}
        disabled={!onEdit}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={[title, text, value].filter(Boolean).join(", ")}
        accessibilityHint={onEdit ? "Opens it for editing" : undefined}
      >
        <View style={styles.editText}>
          <Text
            style={[
              styles.editTitle,
              { color: on ? colors.text : colors.textMuted },
            ]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {text ? (
            <Text style={[styles.editSub, { color: colors.textMuted }]}>
              {text}
            </Text>
          ) : null}
        </View>
        {value ? (
          <View style={styles.editValue}>
            <Text
              style={[
                styles.editAmount,
                { color: on ? colors.text : colors.textMuted },
              ]}
            >
              {value}
            </Text>
            {oldValue ? (
              <Text style={[styles.oldValue, { color: colors.textMuted }]}>
                {oldValue}
              </Text>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>
      <AppSwitch value={on} onChange={onToggle} label={switchLabel} />
    </View>
  );
}

const styles = StyleSheet.create({
  number: {
    flexDirection: "row",
    alignItems: "center",
    width: 104,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  numberInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "right",
    paddingVertical: 8,
  },
  unit: { fontSize: 14, marginLeft: 5 },
  edit: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 16,
  },
  editMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
  },
  editText: { flex: 1 },
  editTitle: { fontSize: 16, fontWeight: "600" },
  editSub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  editValue: { alignItems: "flex-end" },
  editAmount: {
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  oldValue: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
    textDecorationLine: "line-through",
  },
});
