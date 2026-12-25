import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useTheme } from "../../context/ThemeContext";
import { Button, Chip } from "../ui/Kit";
import { BottomSheet, SheetScroll } from "../ui/Sheet";

export const ANY_DISTANCE = 10;

const GENDERS = [
  { id: "All", label: "Everyone" },
  { id: "Men", label: "Men" },
  { id: "Women", label: "Women" },
  { id: "Unisex", label: "Unisex" },
];

type FilterSheetProps = {
  visible: boolean;
  gender: string;
  onGender: (gender: string) => void;
  distance: number;
  onDistance: (km: number) => void;
  /** Without a location there is nothing to measure from. */
  hasLocation: boolean;
  onTurnOnLocation: () => void;
  changed: boolean;
  onReset: () => void;
  doneLabel: string;
  onClose: () => void;
};

export function FilterSheet({
  visible,
  gender,
  onGender,
  distance,
  onDistance,
  hasLocation,
  onTurnOnLocation,
  changed,
  onReset,
  doneLabel,
  onClose,
}: FilterSheetProps) {
  const { colors } = useTheme();

  return (
    <BottomSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <View style={styles.head}>
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
        >
          Filters
        </Text>
        {changed ? (
          <TouchableOpacity
            onPress={onReset}
            style={styles.link}
            accessibilityRole="button"
          >
            <Text style={[styles.linkText, { color: colors.text }]}>Reset</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <SheetScroll>
        <Text style={[styles.label, styles.first, { color: colors.text }]}>
          Salon for
        </Text>
        <View style={styles.chips}>
          {GENDERS.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              active={gender === item.id}
              onPress={() => onGender(item.id)}
              style={styles.chip}
            />
          ))}
        </View>

        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.text }]}>Distance</Text>
          {hasLocation ? (
            <Text style={[styles.value, { color: colors.textMuted }]}>
              {distance >= ANY_DISTANCE
                ? "Any distance"
                : `Within ${distance} km`}
            </Text>
          ) : null}
        </View>
        {hasLocation ? (
          <Slider
            style={styles.slider}
            minimumValue={1}
            maximumValue={ANY_DISTANCE}
            step={1}
            value={distance}
            onValueChange={onDistance}
            minimumTrackTintColor={colors.buttonBackground}
            maximumTrackTintColor={colors.borderSoft}
            thumbTintColor={colors.buttonBackground}
            accessibilityLabel="Distance in kilometres"
          />
        ) : (
          <TouchableOpacity
            onPress={onTurnOnLocation}
            style={styles.location}
            accessibilityRole="button"
          >
            <Text style={[styles.locationText, { color: colors.textMuted }]}>
              Turn on location to choose a distance.{" "}
              <Text style={[styles.linkText, { color: colors.text }]}>
                Turn on
              </Text>
            </Text>
          </TouchableOpacity>
        )}
      </SheetScroll>

      <Button label={doneLabel} onPress={onClose} style={styles.done} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: 20, paddingTop: 16 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  title: { fontSize: 22, fontWeight: "700", letterSpacing: -0.3 },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  linkText: { fontSize: 15, fontWeight: "600" },
  label: { fontSize: 15, fontWeight: "700" },
  first: { marginTop: 12 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 28,
  },
  value: { fontSize: 15, fontVariant: ["tabular-nums"] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  chip: { minHeight: 44, borderRadius: 22 },
  slider: { width: "100%", height: 44, marginTop: 8 },
  location: { minHeight: 44, justifyContent: "center", marginTop: 4 },
  locationText: { fontSize: 15, lineHeight: 21 },
  done: { marginTop: 24 },
});
