import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronRight, MoreHorizontal } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatDuration } from "../../utils/duration";
import { getBarberName } from "../../utils/bookingDisplay";
import { Button, CallButton, IconButton, once, useToneColor } from "../ui/Kit";
import {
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
      <CallButton phone={visit.userId?.phone} name={getVisitName(visit)} square />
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
        onPress={once(() => onOpen("details"))}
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
          <IconButton
            icon={MoreHorizontal}
            label="More"
            look="soft"
            square
            onPress={() => onOpen("details")}
          />
        </View>
      ) : null}
    </View>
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
});
