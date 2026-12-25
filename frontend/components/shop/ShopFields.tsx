import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Camera, MapPin } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { RemoteImage } from "../RemoteImage";
import {
  Field,
  Group,
  once,
  PRESSED,
  Row,
  Segments,
  SwitchRow,
} from "../ui/Kit";
import { NumberRow } from "./FormRows";
import type { ShopForm, ShopType } from "./useShopForm";

const TYPES: { key: ShopType; label: string }[] = [
  { key: "male", label: "Men" },
  { key: "female", label: "Women" },
  { key: "unisex", label: "Everyone" },
];

type ShopProfileProps = {
  shopForm: ShopForm;
  savedCoords?: { lat: number; lng: number } | null;
  nameLocked?: boolean;
  errors?: { name?: string; address?: string };
  /** Rows under the photo, for example the way to the gallery. */
  children?: React.ReactNode;
};

/** Photo, name, address, location and kind of a shop. */
export function ShopProfile({
  shopForm,
  savedCoords,
  nameLocked,
  errors,
  children,
}: ShopProfileProps) {
  const { colors } = useTheme();
  const { form, change, pickImage, findLocation, locating } = shopForm;
  const { coords } = form;
  const saved =
    coords?.lat === savedCoords?.lat && coords?.lng === savedCoords?.lng;

  return (
    <>
      <TouchableOpacity
        onPress={once(pickImage)}
        style={[
          styles.photo,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        activeOpacity={PRESSED}
        accessibilityRole="button"
        accessibilityLabel={form.image ? "Change shop photo" : "Add shop photo"}
      >
        {form.image ? (
          <>
            <RemoteImage
              uri={form.image}
              style={[styles.image, { backgroundColor: colors.surfaceStrong }]}
              resizeMode="cover"
            />
            <View
              style={[
                styles.change,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.changeText, { color: colors.text }]}>
                Change photo
              </Text>
            </View>
          </>
        ) : (
          <>
            <Camera size={24} color={colors.textMuted} />
            <Text style={[styles.photoTitle, { color: colors.text }]}>
              Add shop photo
            </Text>
            <Text style={[styles.photoText, { color: colors.textMuted }]}>
              Customers see it first
            </Text>
          </>
        )}
      </TouchableOpacity>
      {children ? <View style={styles.rows}>{children}</View> : null}

      <View style={styles.fields}>
        <Field
          label="Shop name"
          value={form.name}
          onChangeText={(name) => change({ name })}
          placeholder="Name on your sign"
          editable={!nameLocked}
          hint={nameLocked ? "Change the name in Shop details." : undefined}
          error={errors?.name}
        />
        <Field
          label="Address"
          value={form.address}
          onChangeText={(address) => change({ address })}
          placeholder="Street, area and city"
          multiline
          style={styles.address}
          error={errors?.address}
        />
      </View>
      <Group style={styles.location}>
        <Row
          icon={MapPin}
          title="Use GPS location"
          note={
            !coords
              ? "No location yet. Customers searching nearby will not find your shop."
              : saved
                ? "Location saved. Customers nearby can find your shop."
                : "Location found. It is saved together with your shop."
          }
          noteTone={coords ? "success" : "warning"}
          onPress={locating ? undefined : findLocation}
          right={
            locating ? <ActivityIndicator color={colors.textMuted} /> : null
          }
        />
      </Group>

      <Text style={[styles.label, { color: colors.text }]}>
        Who is your shop for?
      </Text>
      <Segments
        items={TYPES}
        value={form.type}
        onChange={(type) => change({ type })}
      />
    </>
  );
}

/** When customers can book. "Only earliest" shows where the screen saves it. */
export function BookingRules({
  shopForm: { form, change },
  withOnlyEarliest,
}: {
  shopForm: ShopForm;
  withOnlyEarliest?: boolean;
}) {
  return (
    <>
      <Group>
        <NumberRow
          title="Gap between bookings"
          text="Free time after each one"
          unit="min"
          placeholder="0"
          value={form.bufferTime}
          onChange={(bufferTime) => change({ bufferTime })}
        />
        <NumberRow
          title="Shortest notice"
          text="Least time before a visit"
          unit="min"
          placeholder="60"
          value={form.minNotice}
          onChange={(minNotice) => change({ minNotice })}
        />
        <NumberRow
          title="Book ahead"
          text="At most this far ahead"
          unit="days"
          placeholder="30"
          value={form.maxNotice}
          onChange={(maxNotice) => change({ maxNotice })}
        />
      </Group>
      <Group style={styles.switches}>
        <SwitchRow
          title="Accept bookings automatically"
          text={
            form.autoApprove
              ? "New bookings are confirmed at once"
              : "New bookings wait until you accept them"
          }
          value={form.autoApprove}
          onChange={(autoApprove) => change({ autoApprove })}
        />
        {withOnlyEarliest ? (
          <SwitchRow
            title="Only earliest time"
            text={
              form.onlyEarliest
                ? "Customers always get the first free time"
                : "Customers can choose any free time"
            }
            value={form.onlyEarliest}
            onChange={(onlyEarliest) => change({ onlyEarliest })}
          />
        ) : null}
      </Group>
    </>
  );
}

const styles = StyleSheet.create({
  photo: {
    height: 176,
    marginHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: "100%", height: "100%" },
  photoTitle: { fontSize: 16, fontWeight: "600", marginTop: 10 },
  photoText: { fontSize: 13, marginTop: 2 },
  change: {
    position: "absolute",
    right: 12,
    bottom: 12,
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  changeText: { fontSize: 14, fontWeight: "600" },
  rows: { marginTop: 12 },
  fields: { gap: 18, paddingHorizontal: 20, marginTop: 24 },
  address: { minHeight: 72 },
  location: { marginTop: 12 },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginTop: 20,
    marginBottom: 8,
    marginHorizontal: 20,
  },
  switches: { marginTop: 12 },
});
