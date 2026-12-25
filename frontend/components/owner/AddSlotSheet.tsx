import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { formatBookingDay } from "../../utils/bookingDisplay";
import { getIndiaDay, indiaMoment } from "../../utils/date";
import { parsePrice, parseWhole } from "../../utils/input";
import { MonthPicker } from "../shop/MonthPicker";
import { readTime, typeTime } from "../shop/time";
import { Button, Chip, Field, Segments } from "../ui/Kit";
import { NotLoaded } from "../ui/NotLoaded";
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

const FIVE_MINUTES = 5 * 60 * 1000;

/** The time in India, down to five minutes: "14:35" at 14:38. */
const getTimeNow = () => {
  const sinceMidnight = Date.now() - indiaMoment(getIndiaDay(), "00:00");
  return new Date(sinceMidnight - (sinceMidnight % FIVE_MINUTES))
    .toISOString()
    .slice(11, 16);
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
  // null until the owner types one.
  const [typedTime, setTypedTime] = useState<string | null>(null);
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("");
  const [pickedBarber, setPickedBarber] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // What is wrong with a field is shown at the field.
  const [wrong, setWrong] = useState<{
    time?: string;
    duration?: string;
    price?: string;
  }>({});

  useEffect(() => {
    if (!visible) return;
    setDate(getIndiaDay());
    setPicking(false);
    setTypedTime(null);
    setError("");
    setWrong({});
  }, [visible]);

  const team = barbers || [];
  const barberId = team.some((b) => b._id === pickedBarber)
    ? pickedBarber
    : team[0]?._id || "";
  const isWalkIn = kind === "walk-in";
  const today = getIndiaDay();
  const tomorrow = getIndiaDay(1);
  const otherDay = date !== today && date !== tomorrow;
  // A walk-in is usually standing in the salon.
  const time = typedTime ?? (isWalkIn && date === today ? getTimeNow() : "");

  const chooseDay = (day: string) => {
    setDate(day);
    setPicking(false);
  };

  const save = async () => {
    if (saving) return;
    const startTime = readTime(time);
    const minutes = parseWhole(duration);
    const amount = isWalkIn ? parsePrice(price) : 0;
    const problems = {
      time: startTime ? undefined : "Enter a time like 14:30",
      duration: minutes > 0 ? undefined : "Enter the minutes",
      price: Number.isNaN(amount) ? "Enter the price of the visit" : undefined,
    };
    setWrong(problems);
    setError("");
    if (Object.values(problems).some(Boolean)) return;
    if (!barberId) {
      setError(barbers ? "Add a barber first" : "Your team is not loaded yet");
      return;
    }

    setSaving(true);
    try {
      await api.post("/bookings", {
        shopId,
        barberId,
        date,
        startTime,
        totalDuration: minutes,
        type: kind,
        serviceNames: [isWalkIn ? "Walk-in Customer" : "Blocked Slot"],
        totalPrice: amount,
        notes,
      });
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
            setWrong({});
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
              onPress={() => chooseDay(today)}
              style={styles.day}
            />
            <Chip
              label="Tomorrow"
              active={date === tomorrow}
              onPress={() => chooseDay(tomorrow)}
              style={styles.day}
            />
            <Chip
              label={otherDay ? formatBookingDay(date) : "Other day"}
              active={otherDay}
              onPress={() => setPicking(!picking)}
              style={styles.day}
            />
          </View>
          {picking ? (
            <View style={styles.picker}>
              {/* A walk-in from yesterday may still have to be added. */}
              <MonthPicker
                value={date}
                onChange={chooseDay}
                allowPast={isWalkIn}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.pair}>
          <Field
            label={isWalkIn ? "Start time" : "From"}
            value={time}
            onChangeText={(text) => {
              setTypedTime(typeTime(text));
              setWrong({ ...wrong, time: undefined });
            }}
            onBlur={() => {
              if (typedTime) setTypedTime(readTime(typedTime) ?? typedTime);
            }}
            placeholder="14:30"
            keyboardType="number-pad"
            selectTextOnFocus
            error={wrong.time}
            containerStyle={styles.half}
          />
          <Field
            label="Minutes"
            value={duration}
            onChangeText={(text) => {
              setDuration(text);
              setWrong({ ...wrong, duration: undefined });
            }}
            placeholder="30"
            keyboardType="number-pad"
            error={wrong.duration}
            containerStyle={styles.half}
          />
        </View>

        {team.length === 1 ? null : (
          <View>
            {label("Barber")}
            {!barbers ? (
              <NotLoaded
                text="Your team is not loaded yet."
                kind="outline"
                onRetry={() => {
                  setError("");
                  onReloadBarbers();
                }}
              />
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
            onChangeText={(text) => {
              setPrice(text);
              setWrong({ ...wrong, price: undefined });
            }}
            error={wrong.price}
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
  body: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // All three in one line, also on a small phone.
  day: { flexGrow: 1, paddingHorizontal: 8 },
  barber: { maxWidth: "100%" },
  pair: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  picker: { marginTop: 12 },
  rupee: { fontSize: 16 },
});
