import React, { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { Sheet } from "../ui/Sheet";

type RemoveReviewSheetProps = {
  /** The review to remove, or null while the window is closed. */
  review: { _id: string } | null;
  onRemoved: () => void;
  onClose: () => void;
};

/** For the admin, when a review breaks the rules. */
export function RemoveReviewSheet({
  review,
  onRemoved,
  onClose,
}: RemoveReviewSheetProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (review) setError("");
  }, [review]);

  const remove = async () => {
    if (!review || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.delete(`/reviews/${review._id}`);
      onClose();
      onRemoved();
      showToast("Review removed", "success");
    } catch (e) {
      setError(getErrorMessage(e, "The review was not removed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={Boolean(review)}
      title="Remove this review?"
      text="Customers will not see it any more, and its stars no longer count. This cannot be undone."
      confirmLabel="Remove"
      cancelLabel="Keep"
      busy={busy}
      error={error}
      onConfirm={remove}
      onClose={onClose}
    />
  );
}
