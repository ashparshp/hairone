import React, { useEffect, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { formatBookingDay } from "../../utils/bookingDisplay";
import { formatLocalDate, getIndiaDay } from "../../utils/date";
import { parsePrice, parseWhole } from "../../utils/input";
import { Button, Chip, Field, Segments } from "../ui/Kit";
import { OwnerSheet } from "./OwnerSheet";

type AddSlotSheetProps = {
  visible: boolean;
  shopId: string | null;
  /** null until they are loaded. */
  barbers: { _id: string; name: string }[] | null;
  onReloadBarbers: () => void;
  onAdded: (kind: "walk-in" | "blocked") => void;
  onClose: () => void;
};

/** A customer without the app, or time that nobody can book. */
export function AddSlotSheet({
  visible,
  shopId,
  barbers,
  onReloadBarbers,
  onAdded,
  onClose,
}: AddSlotSheetProps) {
  const { colors } = useTheme();
  const [kind, setKind] = useState<"walk-in" | "blocked">("walk-in");
  const [date, setDate] = useState(() => getIndiaDay());
  const [picking, setPicking] = useState(false);
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("");
  const [pickedBarber, setPickedBarber] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setDate(getIndiaDay());
    setPicking(false);
    setError("");
  }, [visible]);

  const team = barbers || [];
  const barberId = team.some((b) => b._id === pickedBarber)
    ? pickedBarber
    : team[0]?._id || "";
  const isWalkIn = kind === "walk-in";
  const today = getIndiaDay();
  const tomorrow = getIndiaDay(1);
  const otherDay = date !== today && date !== tomorrow;

  const save = async () => {
    const minutes = parseWhole(duration);
    if (!time || !(minutes > 0)) {
      setError("Enter a time and a duration in minutes");
      return;
    }
    if (barbers && !barbers.length) {
      setError("Add a barber first");
      return;
    }
    const amount = isWalkIn ? parsePrice(price) : 0;
    if (Number.isNaN(amount)) {
      setError("Enter the price of the visit");
      return;
    }
    if (saving) return;

    setError("");
    setSaving(true);
    try {
      await api.post("/bookings", {
        shopId,
        barberId,
        date,
        startTime: time,
        totalDuration: minutes,
        type: kind,
        serviceNames: [isWalkIn ? "Walk-in Customer" : "Blocked Slot"],
        totalPrice: amount,
        notes,
      });
      setTime("");
      setNotes("");
      setPrice("");
      onAdded(kind);
    } catch (e: any) {
      setError(e.response?.data?.message || "This was not saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const label = (text: string) => (
    <Text style={[styles.label, { color: colors.text }]}>{text}</Text>
  );

  return (
    <OwnerSheet
      visible={visible}
      title="Add to schedule"
      error={error}
      footer={
        <Button
          label={isWalkIn ? "Add walk-in" : "Block this time"}
          busy={saving}
          onPress={save}
        />
      }
      onClose={onClose}
    >
      <View style={styles.kind}>
        <Segments
          items={[
            { key: "walk-in", label: "Walk-in" },
            { key: "blocked", label: "Block time" },
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setError("");
          }}
        />
      </View>

      <View style={styles.form}>
        <View>
          {label("Day")}
          <View style={styles.chips}>
            <Chip
              label="Today"
              active={date === today}
              onPress={() => setDate(today)}
            />
            <Chip
              label="Tomorrow"
              active={date === tomorrow}
              onPress={() => setDate(tomorrow)}
            />
            <Chip
              label={otherDay ? formatBookingDay(date) : "Other day"}
              active={otherDay}
              onPress={() => setPicking(true)}
            />
          </View>
          {picking ? (
            <DateTimePicker
              value={new Date(`${date}T12:00:00`)}
              mode="date"
              display="default"
              onChange={(event, picked) => {
                setPicking(Platform.OS === "ios");
                if (event.type !== "dismissed" && picked) {
                  setDate(formatLocalDate(picked));
                }
              }}
            />
          ) : null}
        </View>

        <View style={styles.pair}>
          <Field
            label={isWalkIn ? "Start time" : "From"}
            value={time}
            onChangeText={setTime}
            placeholder="14:30"
            containerStyle={styles.half}
          />
          <Field
            label="Minutes"
            value={duration}
            onChangeText={setDuration}
            placeholder="30"
            keyboardType="numeric"
            containerStyle={styles.half}
          />
        </View>

        {team.length === 1 ? null : (
          <View>
            {label("Barber")}
            {!barbers ? (
              <TouchableOpacity
                style={styles.reload}
                onPress={onReloadBarbers}
                accessibilityRole="button"
              >
                <Text style={[styles.body, { color: colors.textMuted }]}>
                  Your team is not loaded yet. Tap to try again.
                </Text>
              </TouchableOpacity>
            ) : !team.length ? (
              <Text style={[styles.body, { color: colors.textMuted }]}>
                No barbers yet. Add one under My Shop first.
              </Text>
            ) : (
              <View style={styles.chips}>
                {team.map((barber) => (
                  <Chip
                    key={barber._id}
                    label={barber.name}
                    active={barber._id === barberId}
                    onPress={() => setPickedBarber(barber._id)}
                    style={styles.barber}
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {isWalkIn ? (
          <Field
            label="Price"
            value={price}
            onChangeText={setPrice}
            placeholder="250"
            keyboardType="decimal-pad"
            left={<Text style={[styles.rupee, { color: colors.text }]}>₹</Text>}
          />
        ) : null}

        <Field
          label={isWalkIn ? "Customer's name or a note" : "Reason"}
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional"
        />
      </View>
    </OwnerSheet>
  );
}

const styles = StyleSheet.create({
  kind: { marginTop: 8 },
  form: { paddingHorizontal: 20, gap: 18, paddingBottom: 2 },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  barber: { maxWidth: "100%" },
  pair: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  reload: { minHeight: 44, justifyContent: "center" },
  rupee: { fontSize: 16 },
});
