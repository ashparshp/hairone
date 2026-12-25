import React from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatDuration } from "../../utils/duration";
import {
  formatServices,
  getBarberName,
  getPrice,
  isActiveBooking,
} from "../../utils/bookingDisplay";
import { formatRupees } from "../../utils/adminDisplay";
import {
  Button,
  CallButton,
  Group,
  InfoRow,
  Row,
  webNoOutline,
} from "../ui/Kit";
import { OwnerSheet } from "./OwnerSheet";
import {
  canBeNoShow,
  canCheckIn,
  formatVisitDay,
  formatVisitTime,
  getToCollect,
  getVisitMoney,
  getVisitName,
  getVisitNote,
  getVisitServices,
  getVisitStatus,
  isBlock,
  isWalkIn,
  type Visit,
} from "./visits";

export type VisitStep = "details" | "pin" | "complete" | "no-show" | "cancel";

type VisitSheetProps = {
  visible: boolean;
  visit: Visit | null;
  step: VisitStep;
  pin: string;
  error: string;
  busy: boolean;
  now: number;
  onPin: (pin: string) => void;
  onStep: (step: VisitStep) => void;
  /** Only when the step was opened from the details. */
  onBack?: () => void;
  onAccept: () => void;
  onCheckIn: () => void;
  onSubmitPin: () => void;
  onMove: (status: "completed" | "no-show" | "cancelled") => void;
  onClose: () => void;
};

/**
 * Everything about one visit, and the questions before its status changes.
 * The steps share one window: iOS cannot open one while another closes.
 */
export function VisitSheet({ visit, step, ...props }: VisitSheetProps) {
  if (!visit) return null;
  const content =
    step === "details"
      ? getDetails({ visit, ...props })
      : step === "pin"
        ? getPinStep({ visit, ...props })
        : getQuestionStep({ visit, step, ...props });
  return (
    <OwnerSheet
      visible={props.visible}
      error={props.error}
      closeButton={step === "details"}
      onClose={props.onClose}
      {...content}
    />
  );
}

type SheetContent = {
  title: string;
  text: string;
  children?: React.ReactNode;
  footer: React.ReactNode;
};

type StepProps = Omit<VisitSheetProps, "visit" | "step"> & { visit: Visit };

function getDetails({
  visit,
  busy,
  now,
  onStep,
  onAccept,
  onCheckIn,
}: StepProps): SheetContent {
  const money = getVisitMoney(visit);
  const services = getVisitServices(visit);
  const barber = getBarberName(visit);
  const duration = formatDuration(visit.totalDuration);
  const note = getVisitNote(visit);
  const phone = visit.userId?.phone;
  const price = getPrice(visit);
  // The amount to collect can be lower than the price when credit was used.
  const showPrice = money && isActiveBooking(visit) && getToCollect(visit) !== price;

  const noShow = canBeNoShow(visit, now) ? (
    <Button
      label="No-show"
      kind="outline"
      disabled={busy}
      onPress={() => onStep("no-show")}
      style={styles.half}
    />
  ) : null;
  const buttons =
    visit.status === "pending" ? (
      <>
        <Button label="Accept" busy={busy} onPress={onAccept} />
        <Button
          label="Decline"
          kind="outline"
          disabled={busy}
          onPress={() => onStep("cancel")}
        />
      </>
    ) : visit.status === "upcoming" ? (
      <>
        {canCheckIn(visit, now) ? (
          <Button label="Check in" busy={busy} onPress={onCheckIn} />
        ) : null}
        <View style={styles.pair}>
          {noShow}
          <Button
            label="Cancel visit"
            kind="outline"
            disabled={busy}
            onPress={() => onStep("cancel")}
            style={styles.half}
          />
        </View>
      </>
    ) : visit.status === "checked-in" ? (
      <>
        <Button
          label="Complete visit"
          disabled={busy}
          onPress={() => onStep("complete")}
        />
        {noShow ? <View style={styles.pair}>{noShow}</View> : null}
      </>
    ) : visit.status === "blocked" ? (
      <Button
        label="Open this time again"
        kind="outline"
        disabled={busy}
        onPress={() => onStep("cancel")}
      />
    ) : null;

  return {
    title: getVisitName(visit),
    text: `${formatVisitDay(visit.date)}, ${formatVisitTime(visit)}`,
    footer: buttons,
    children: (
      <Group style={styles.group}>
        {phone ? (
          <Row
            title={phone}
            right={<CallButton phone={phone} name={getVisitName(visit)} />}
          />
        ) : null}
        <InfoRow label="Status" value={getVisitStatus(visit).label} />
        {services ? (
          <InfoRow label="Services" value={(visit.serviceNames || []).join(", ")} />
        ) : null}
        {barber ? <InfoRow label="Barber" value={barber} /> : null}
        {duration ? <InfoRow label="Length" value={duration} /> : null}
        {showPrice ? <InfoRow label="Price" value={formatRupees(price)} /> : null}
        {money ? (
          <InfoRow
            label={isActiveBooking(visit) ? "Payment" : "Price"}
            value={money.text}
            strong
          />
        ) : null}
        {note ? <InfoRow label="Note" value={note} /> : null}
      </Group>
    ),
  };
}

function getPinStep({
  visit,
  pin,
  error,
  busy,
  onPin,
  onSubmitPin,
  onBack,
  onClose,
}: StepProps): SheetContent {
  return {
    title: `Check in ${getVisitName(visit)}`,
    text: "Ask for the PIN on their ticket.",
    footer: (
      <StepButtons
        confirm="Check in"
        busy={busy}
        onConfirm={onSubmitPin}
        onBack={onBack}
        onClose={onClose}
      />
    ),
    children: (
      <PinInput
        value={pin}
        wrong={Boolean(error)}
        onChange={onPin}
        onSubmit={onSubmitPin}
      />
    ),
  };
}

function PinInput({
  value,
  wrong,
  onChange,
  onSubmit,
}: {
  value: string;
  wrong: boolean;
  onChange: (pin: string) => void;
  onSubmit: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      style={[
        styles.pin,
        webNoOutline,
        {
          color: colors.text,
          backgroundColor: colors.card,
          borderColor: wrong ? colors.statusDanger : colors.border,
        },
      ]}
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      placeholder="––––"
      placeholderTextColor={colors.textMuted}
      keyboardType="number-pad"
      maxLength={6}
      autoFocus
      accessibilityLabel="PIN of the customer"
    />
  );
}

function getQuestion(visit: Visit, step: "complete" | "no-show" | "cancel") {
  const name = getVisitName(visit);
  const day = formatVisitDay(visit.date);
  const when = `${day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day}, ${visit.startTime}`;
  if (step === "complete") {
    const due = getToCollect(visit);
    return {
      title: "Complete this visit?",
      text: due
        ? `Collect ${formatRupees(due)} from ${name} first. This cannot be undone.`
        : "This cannot be undone.",
      confirm: "Complete",
      status: "completed" as const,
    };
  }
  if (step === "no-show") {
    return {
      title: "Mark as no-show?",
      text: `${name} did not come (${when}). This cannot be undone.`,
      confirm: "Mark no-show",
      status: "no-show" as const,
    };
  }
  if (isBlock(visit)) {
    return {
      title: "Open this time again?",
      text: `Customers can then book ${when}.`,
      confirm: "Open time",
      status: "cancelled" as const,
    };
  }
  if (visit.status === "pending") {
    return {
      title: "Decline this request?",
      text: `${name} asked for ${when}${
        formatServices(visit) ? `, ${formatServices(visit)}` : ""
      }. This cannot be undone.`,
      confirm: "Decline",
      status: "cancelled" as const,
    };
  }
  return {
    title: isWalkIn(visit) ? "Cancel this walk-in?" : "Cancel this visit?",
    text: `${name}, ${when}. This cannot be undone.`,
    confirm: "Cancel visit",
    status: "cancelled" as const,
  };
}

function getQuestionStep({
  visit,
  step,
  busy,
  onMove,
  onBack,
  onClose,
}: StepProps & { step: "complete" | "no-show" | "cancel" }): SheetContent {
  const { title, text, confirm, status } = getQuestion(visit, step);
  return {
    title,
    text,
    footer: (
      <StepButtons
        confirm={confirm}
        busy={busy}
        onConfirm={() => onMove(status)}
        onBack={onBack}
        onClose={onClose}
      />
    ),
  };
}

type StepButtonsProps = Pick<StepProps, "busy" | "onBack" | "onClose"> & {
  confirm: string;
  onConfirm: () => void;
};

function StepButtons({
  confirm,
  busy,
  onConfirm,
  onBack,
  onClose,
}: StepButtonsProps) {
  return (
    <View style={styles.pair}>
      <Button
        label={onBack ? "Back" : "Cancel"}
        kind="outline"
        disabled={busy}
        onPress={onBack || onClose}
        style={styles.half}
      />
      <Button
        label={confirm}
        busy={busy}
        onPress={onConfirm}
        style={styles.half}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: 16 },
  pair: { flexDirection: "row", gap: 10 },
  half: { flex: 1, paddingHorizontal: 8 },
  pin: {
    minHeight: 60,
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    textAlign: "center",
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: 6,
  },
});
