import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatDuration } from "../../utils/duration";
import { tick } from "../../utils/haptics";
import { formatMoney } from "../../utils/money";
import { Group } from "../ui/Kit";
import { PickMark } from "./PickMark";

type HeadProps = {
  name: string;
  details: string;
  price: number;
  /** Shown crossed out when it is more than the price. */
  oldPrice: number;
  picked: boolean;
};

function Head({ name, details, price, oldPrice, picked }: HeadProps) {
  const { colors } = useTheme();
  const now = formatMoney(price);
  const before = formatMoney(oldPrice);
  return (
    <View style={styles.head}>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text style={[styles.small, { color: colors.textMuted }]}>
          {details}
        </Text>
      </View>
      <View style={styles.prices}>
        <Text style={[styles.price, { color: colors.text }]}>{now}</Text>
        {oldPrice > price && before !== now ? (
          <Text style={[styles.small, styles.old, { color: colors.textMuted }]}>
            {before}
          </Text>
        ) : null}
      </View>
      <PickMark picked={picked} />
    </View>
  );
}

const lowered = (price: number, percent: number) => price * (1 - percent / 100);

type ServiceProps = {
  service: { name: string; price: number; duration: number };
  discount: number;
  picked: boolean;
  onPress: () => void;
};

/** One service of the menu, as a row inside a Group. */
export function ServiceRow({
  service,
  discount,
  picked,
  onPress,
}: ServiceProps) {
  return (
    <TouchableOpacity
      onPress={() => {
        tick();
        onPress();
      }}
      activeOpacity={0.6}
      accessibilityRole="checkbox"
      accessibilityLabel={`${service.name}, ${formatDuration(service.duration)}, ${formatMoney(lowered(service.price, discount))}`}
      accessibilityState={{ checked: picked }}
    >
      <Head
        name={service.name}
        details={`${formatDuration(service.duration)}${discount > 0 ? ` · ${discount}% off` : ""}`}
        price={lowered(service.price, discount)}
        oldPrice={service.price}
        picked={picked}
      />
    </TouchableOpacity>
  );
}

type ComboProps = {
  combo: {
    name: string;
    price: number;
    originalPrice: number;
    duration: number;
    items?: string[];
  };
  /** The services in the combo that the salon still has. */
  services: { name: string; price: number }[];
  discount: number;
  picked: boolean;
  onPress: () => void;
};

/** A combo, what is in it, and how its price comes about. */
export function ComboCard({
  combo,
  services,
  discount,
  picked,
  onPress,
}: ComboProps) {
  const price = lowered(combo.price, discount);
  const saving = combo.originalPrice - combo.price;
  const count = combo.items?.length || 0;
  const hasLines = services.length > 0 || saving > 0 || discount > 0;
  return (
    <TouchableOpacity
      onPress={() => {
        tick();
        onPress();
      }}
      activeOpacity={0.6}
      accessibilityRole="checkbox"
      accessibilityLabel={`${combo.name}, ${formatDuration(combo.duration)}, ${formatMoney(price)}`}
      accessibilityState={{ checked: picked }}
    >
      <Group>
        <Head
          name={combo.name}
          details={`${formatDuration(combo.duration)} · ${count} ${count === 1 ? "service" : "services"}`}
          price={price}
          oldPrice={Math.max(combo.originalPrice, combo.price)}
          picked={picked}
        />
        {hasLines ? (
          <View style={styles.lines}>
            {services.map((service, index) => (
              <Line
                key={index}
                label={service.name}
                value={formatMoney(service.price)}
              />
            ))}
            {saving > 0 ? (
              <Line strong label="You save" value={formatMoney(saving)} />
            ) : null}
            {discount > 0 ? (
              <Line
                strong
                label={`${discount}% off`}
                value={`− ${formatMoney((combo.price * discount) / 100)}`}
              />
            ) : null}
          </View>
        ) : null}
      </Group>
    </TouchableOpacity>
  );
}

function Line({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  const color = strong ? colors.text : colors.textMuted;
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, { color }]}>{label}</Text>
      <Text style={[styles.lineValue, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  text: { flex: 1 },
  name: { fontSize: 16, fontWeight: "600" },
  small: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  prices: { alignItems: "flex-end" },
  price: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  old: { textDecorationLine: "line-through" },
  lines: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 20 },
  lineLabel: { flex: 1, fontSize: 14, lineHeight: 20 },
  lineValue: { fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] },
});
