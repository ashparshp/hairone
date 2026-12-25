import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Check, Layers } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage, plural } from "../../utils/adminDisplay";
import { parsePrice } from "../../utils/input";
import { formatMoney } from "../../utils/money";
import { Empty, Field, Group } from "../ui/Kit";
import { EditRow } from "./FormRows";
import { FormSheet } from "./FormSheet";

/** The combos of a shop as a list, and the sheet to add or change one. */
export function useCombos(shop: any, onShop: (shop: any) => void) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const services: any[] = shop?.services || [];
  const combos: any[] = shop?.combos || [];
  const path = `/shops/${shop?._id}/combos`;
  const possible = services.length > 1;

  const parts = services.filter((service) => chosen.includes(service._id));
  const originalPrice = parts.reduce((sum, s) => sum + s.price, 0);
  const duration = parts.reduce((sum, s) => sum + s.duration, 0);

  const show = (item: any) => {
    setEditing(item);
    setName(item?.name || "");
    setPrice(item ? String(item.price) : "");
    setChosen(item?.items || []);
    setError("");
    setOpen(true);
  };

  const choose = (id: string) => {
    setError("");
    setChosen((current) =>
      current.includes(id)
        ? current.filter((other) => other !== id)
        : [...current, id],
    );
  };

  const save = async () => {
    if (!name.trim() || !price || chosen.length < 2) {
      setError("Please enter name, price and select at least 2 services.");
      return;
    }
    const amount = parsePrice(price);
    if (Number.isNaN(amount)) {
      setError("Enter a price like 500 or 499.50.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const body = {
        name,
        price: amount,
        originalPrice,
        duration,
        items: chosen,
      };
      const res = editing
        ? await api.put(`${path}/${editing._id}`, body)
        : await api.post(path, body);
      onShop(res.data);
      setOpen(false);
      showToast(editing ? "Combo updated" : "Combo added", "success");
    } catch (e) {
      console.log(e);
      setError(
        getErrorMessage(
          e,
          editing ? "Failed to update combo." : "Failed to add combo.",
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
      showToast("Combo deleted", "success");
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete combo"));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (item: any, isAvailable: boolean) => {
    try {
      const res = await api.put(`${path}/${item._id}`, { isAvailable });
      onShop(res.data);
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to update status"), "error");
    }
  };

  const list = combos.length ? (
    <Group>
      {combos.map((item) => {
        const on = item.isAvailable !== false;
        const count = plural(item.items?.length || 0, "service");
        return (
          <EditRow
            key={item._id}
            title={item.name}
            text={`${count}, ${item.duration} min${on ? "" : ", not bookable"}`}
            value={formatMoney(item.price)}
            oldValue={
              item.originalPrice > item.price
                ? formatMoney(item.originalPrice)
                : undefined
            }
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
      icon={Layers}
      title="No combos yet"
      text={
        possible
          ? "Put services together at one lower price, for example haircut and shave."
          : "A combo puts two or more services together. Add at least two services first."
      }
    />
  );

  const sheet = (
    <FormSheet
      visible={open}
      title={editing ? "Edit combo" : "Add combo"}
      confirmLabel={editing ? "Save" : "Add"}
      busy={busy}
      error={error}
      onConfirm={save}
      onClose={() => setOpen(false)}
      remove={
        editing
          ? {
              label: "Delete combo",
              question: `Delete ${editing.name}?`,
              text: "Customers can no longer book it. Its services stay in your list.",
              onConfirm: remove,
            }
          : undefined
      }
    >
      <Field
        label="Name"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError("");
        }}
        placeholder="Haircut and shave"
        maxLength={120}
      />
      <View>
        <Text style={[styles.label, { color: colors.text }]}>
          Services in it
        </Text>
        <Group style={styles.services}>
          {services.map((service) => {
            const checked = chosen.includes(service._id);
            return (
              <TouchableOpacity
                key={service._id}
                style={styles.service}
                onPress={() => choose(service._id)}
                activeOpacity={0.6}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={service.name}
              >
                <View
                  style={[
                    styles.check,
                    {
                      backgroundColor: checked
                        ? colors.buttonBackground
                        : colors.card,
                      borderColor: checked
                        ? colors.buttonBackground
                        : colors.borderSoft,
                    },
                  ]}
                >
                  {checked ? <Check size={14} color={colors.buttonText} /> : null}
                </View>
                <Text
                  style={[styles.serviceName, { color: colors.text }]}
                  numberOfLines={2}
                >
                  {service.name}
                </Text>
                <Text style={[styles.servicePrice, { color: colors.textMuted }]}>
                  {formatMoney(service.price)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Group>
      </View>
      <Field
        label="Combo price (₹)"
        value={price}
        onChangeText={(text) => {
          setPrice(text);
          setError("");
        }}
        placeholder="500"
        keyboardType="decimal-pad"
        hint={
          chosen.length > 1
            ? `${formatMoney(originalPrice)} when booked one by one, ${duration} min in total.`
            : "Choose at least two services."
        }
      />
    </FormSheet>
  );

  return { list, sheet, add: () => show(null), possible };
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  services: { marginHorizontal: 0, borderRadius: 14 },
  service: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceName: { flex: 1, fontSize: 15 },
  servicePrice: { fontSize: 15, fontVariant: ["tabular-nums"] },
});
