import React from "react";
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronRight, MoreHorizontal, Phone } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { getBarberName } from "../../utils/bookingDisplay";
import { Button, useToneColor, type KitIcon } from "../ui/Kit";
import {
  formatDuration,
  getVisitMoney,
  getVisitName,
  getVisitNote,
  getVisitServices,
  getVisitStatus,
  isBlock,
  type Visit,
} from "./visits";
import type { VisitStep } from "./VisitSheet";

type VisitRowProps = {
  visit: Visit;
  /** The visit to act on next gets the dark button. */
  first: boolean;
  /** Later days only show the visit, its actions are one tap away. */
  withActions: boolean;
  busy: boolean;
  onAccept: () => void;
  onCheckIn: () => void;
  onOpen: (step: VisitStep) => void;
};

export function VisitRow({
  visit,
  first,
  withActions,
  busy,
  onAccept,
  onCheckIn,
  onOpen,
}: VisitRowProps) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const status = getVisitStatus(visit);
  const money = getVisitMoney(visit);
  const over = visit.status === "cancelled" || visit.status === "no-show";
  const quiet = over || isBlock(visit);
  const services = getVisitServices(visit);
  const note = getVisitNote(visit);
  const who = [getBarberName(visit), formatDuration(visit.totalDuration)]
    .filter(Boolean)
    .join(", ");
  const kind = first ? "primary" : "plain";

  const actions = !withActions ? null : visit.status === "pending" ? (
    <>
      <Button
        label="Accept"
        kind={kind}
        busy={busy}
        onPress={onAccept}
        style={styles.action}
      />
      <Button
        label="Decline"
        kind="plain"
        disabled={busy}
        onPress={() => onOpen("cancel")}
        style={styles.action}
      />
    </>
  ) : visit.status === "upcoming" ? (
    <>
      <Button
        label="Check in"
        kind={kind}
        busy={busy}
        onPress={onCheckIn}
        style={styles.action}
      />
      <CallSquare visit={visit} />
    </>
  ) : visit.status === "checked-in" ? (
    <Button
      label="Complete visit"
      kind={kind}
      busy={busy}
      onPress={() => onOpen("complete")}
      style={styles.action}
    />
  ) : null;

  return (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.body}
        onPress={() => onOpen("details")}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityHint="Opens the details of this visit"
      >
        <View style={styles.text}>
          <View style={styles.top}>
            <Text
              style={[
                styles.time,
                { color: quiet ? colors.textMuted : colors.text },
              ]}
            >
              {visit.startTime}
            </Text>
            <Text style={[styles.status, { color: toneColor(status.tone) }]}>
              {status.label}
            </Text>
            {money && !over ? (
              <Text
                style={[
                  styles.money,
                  { color: money.paid ? colors.statusSuccess : colors.text },
                ]}
              >
                {money.text}
              </Text>
            ) : null}
          </View>
          <Text
            style={[
              styles.name,
              { color: quiet ? colors.textMuted : colors.text },
            ]}
            numberOfLines={2}
          >
            {getVisitName(visit)}
          </Text>
          {services ? (
            <Text
              style={[styles.line, { color: colors.textMuted }]}
              numberOfLines={2}
            >
              {services}
            </Text>
          ) : null}
          {who ? (
            <Text style={[styles.line, { color: colors.textMuted }]}>{who}</Text>
          ) : null}
          {note ? (
            <Text
              style={[styles.line, { color: colors.textMuted }]}
              numberOfLines={2}
            >
              {note}
            </Text>
          ) : null}
        </View>
        {actions ? null : (
          <View style={styles.chevron}>
            <ChevronRight size={18} color={colors.iconInactive} />
          </View>
        )}
      </TouchableOpacity>
      {actions ? (
        <View style={styles.actions}>
          {actions}
          <SquareButton
            icon={MoreHorizontal}
            label="More"
            onPress={() => onOpen("details")}
          />
        </View>
      ) : null}
    </View>
  );
}

function CallSquare({ visit }: { visit: Visit }) {
  const { showToast } = useToast();
  const phone = visit.userId?.phone;
  if (!phone) return null;
  return (
    <SquareButton
      icon={Phone}
      label={`Call ${getVisitName(visit)}`}
      onPress={() =>
        Linking.openURL(`tel:${phone}`).catch(() =>
          showToast("Could not start the call", "error"),
        )
      }
    />
  );
}

function SquareButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: KitIcon;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[styles.square, { backgroundColor: colors.surfaceSoft }]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon size={20} color={colors.text} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 14 },
  body: { justifyContent: "center" },
  text: { flexShrink: 1 },
  // Beside the text, below the amount, so all amounts end at the same edge.
  chevron: { position: "absolute", right: -4, top: 0, bottom: 0, justifyContent: "center" },
  // The amount moves to the next line when a small phone has no room for it.
  top: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 8,
  },
  time: { fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  status: { flexGrow: 1, fontSize: 14, fontWeight: "600" },
  money: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  name: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600",
    marginTop: 4,
    marginRight: 24,
  },
  line: { fontSize: 14, lineHeight: 20, marginRight: 24 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  action: { flex: 1, paddingHorizontal: 8 },
  square: {
    width: 50,
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
