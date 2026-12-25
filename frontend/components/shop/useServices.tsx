import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Scissors } from "lucide-react-native";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { parsePrice, parseWhole } from "../../utils/input";
import { formatMoney } from "../../utils/money";
import { formatDuration } from "../../utils/duration";
import { Empty, Field, Group } from "../ui/Kit";
import { EditRow } from "./FormRows";
import { FormSheet } from "./FormSheet";
import { useAvailability } from "./useAvailability";

/**
 * The services of a shop as a list, and the sheet to add or change one.
 * onShop gets the shop as the server returns it after every change.
 */
export function useServices(shop: any, onShop: (shop: any) => void) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const services: any[] = shop?.services || [];
  const path = `/shops/${shop?._id}/services`;
  const { isOn, toggle } = useAvailability(path, onShop);

  const amount = parsePrice(price);
  const minutes = parseWhole(duration);
  const problems = {
    name: name.trim() ? undefined : "Enter a name",
    price: Number.isNaN(amount) ? "Enter a price like 350" : undefined,
    minutes: minutes > 0 ? undefined : "Enter whole minutes",
  };
  const shown = tried ? problems : undefined;

  const show = (item: any) => {
    setEditing(item);
    setName(item?.name || "");
    setPrice(item ? String(item.price) : "");
    setDuration(item ? String(item.duration) : "");
    setTried(false);
    setError("");
    setOpen(true);
  };

  const change = (set: (text: string) => void) => (text: string) => {
    set(text);
    setError("");
  };

  const save = async () => {
    setTried(true);
    if (problems.name || problems.price || problems.minutes) return;

    setBusy(true);
    setError("");
    try {
      const body = { name, price: amount, duration: minutes };
      const res = editing
        ? await api.put(`${path}/${editing._id}`, body)
        : await api.post(path, body);
      onShop(res.data);
      setOpen(false);
      showToast(editing ? "Service updated" : "Service added", "success");
    } catch (e) {
      console.log(e);
      setError(
        getErrorMessage(
          e,
          editing ? "Failed to update service." : "Failed to add service.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.delete(`${path}/${editing._id}`);
      onShop(res.data);
      setOpen(false);
      showToast("Service deleted", "success");
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete service"));
    } finally {
      setBusy(false);
    }
  };

  const list = services.length ? (
    <Group>
      {services.map((item) => {
        const on = isOn(item);
        return (
          <EditRow
            key={item._id}
            title={item.name}
            text={`${formatDuration(item.duration)}${on ? "" : ", not bookable"}`}
            value={formatMoney(item.price)}
            on={on}
            onToggle={(next) => toggle(item, next)}
            switchLabel={`${item.name} can be booked`}
            onEdit={() => show(item)}
          />
        );
      })}
    </Group>
  ) : (
    <Empty
      icon={Scissors}
      title="No services yet"
      text="Add what you offer, with a price and how long it takes."
    />
  );

  const sheet = (
    <FormSheet
      visible={open}
      title={editing ? "Edit service" : "Add service"}
      confirmLabel={editing ? "Save" : "Add"}
      busy={busy}
      error={error}
      onConfirm={save}
      onClose={() => setOpen(false)}
      remove={
        editing
          ? {
              label: "Delete service",
              question: `Delete ${editing.name}?`,
              text: "Customers can no longer book it. To hide it for a while, switch it off instead.",
              onConfirm: remove,
            }
          : undefined
      }
    >
      <Field
        label="Name"
        value={name}
        onChangeText={change(setName)}
        placeholder="Haircut and wash"
        maxLength={120}
        error={shown?.name}
      />
      <View style={styles.pair}>
        <Field
          containerStyle={styles.half}
          label="Price (₹)"
          value={price}
          onChangeText={change(setPrice)}
          placeholder="350"
          keyboardType="decimal-pad"
          error={shown?.price}
        />
        <Field
          containerStyle={styles.half}
          label="Minutes"
          value={duration}
          onChangeText={change(setDuration)}
          placeholder="30"
          keyboardType="number-pad"
          error={shown?.minutes}
        />
      </View>
    </FormSheet>
  );

  return { list, sheet, add: () => show(null) };
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: 12 },
  half: { flex: 1, minWidth: 0 },
});
