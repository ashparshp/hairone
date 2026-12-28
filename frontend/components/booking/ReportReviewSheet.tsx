import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { Chip } from "../ui/Kit";
import { Sheet } from "../ui/Sheet";

const REASONS = [
  "Rude or hateful",
  "Not true",
  "Spam or an ad",
  "Shows private details",
];

type ReportReviewSheetProps = {
  /** The review to report, or null while the window is closed. */
  review: { _id: string; comment?: string; userId?: any } | null;
  shopName?: string;
  onClose: () => void;
};

/** Sends the review to our support, where an admin looks at it. */
export function ReportReviewSheet({
  review,
  shopName,
  onClose,
}: ReportReviewSheetProps) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!review) return;
    setReason("");
    setError("");
  }, [review]);

  const send = async () => {
    if (!review || !reason || sending) return;
    setSending(true);
    setError("");
    try {
      await api.post("/support", {
        subject: "Report a review",
        message: [
          `Reason: ${reason}`,
          `Salon: ${shopName || "-"}`,
          `Review by: ${review.userId?.name || "Customer"}`,
          `Text: ${review.comment || "-"}`,
          `Review number: ${review._id}`,
        ].join("\n"),
      });
      onClose();
      showToast("Thank you. We will look at this review.", "success");
    } catch (e) {
      setError(getErrorMessage(e, "Your report was not sent. Try again."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      visible={Boolean(review)}
      title="Report this review"
      text="Tell us what is wrong with it. The writer does not see who reported it."
      confirmLabel="Send"
      cancelLabel="Cancel"
      busy={sending}
      disabled={!reason}
      error={error}
      onConfirm={send}
      onClose={onClose}
    >
      <View style={styles.reasons}>
        {REASONS.map((text) => (
          <Chip
            key={text}
            label={text}
            active={reason === text}
            onPress={() => setReason(text)}
          />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
