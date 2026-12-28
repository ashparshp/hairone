import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getServerFeatures } from "../../services/features";
import { getErrorMessage } from "../../utils/adminDisplay";
import { formatMoney } from "../../utils/money";
import { Field } from "../ui/Kit";
import { afterSheet, Sheet } from "../ui/Sheet";

type Props = { visible: boolean; onClose: () => void };

/** Typing the word makes a stray double tap harmless. */
export function DeleteAccountSheet({ visible, onClose }: Props) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const [word, setWord] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [accountKept, setAccountKept] = useState(false);

  useEffect(() => {
    if (!visible) return;
    void getServerFeatures().then((f) => setAccountKept(f.keepsAccounts));
    setWord("");
    setError("");
  }, [visible]);

  const canDelete = word.trim().toUpperCase() === "DELETE";

  const remove = async () => {
    if (deleting || !canDelete) return;
    setDeleting(true);
    setError("");
    try {
      await api.delete("/auth/account");
      onClose();
      afterSheet(() => {
        logout();
        showToast("Your account is deleted", "success");
      });
    } catch (e) {
      setError(getErrorMessage(e, "Your account was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const credit = user?.walletBalance
    ? ` and your ${formatMoney(user.walletBalance)} account credit is lost`
    : "";
  const meaning = accountKept
    ? "Upcoming bookings are cancelled and you are logged out. If you sign in again within 30 days, your account comes back. After that your details are erased for good."
    : `This is permanent. Upcoming bookings are cancelled${credit}.`;
  const forOwner =
    user?.role !== "owner"
      ? ""
      : accountKept
        ? " Your salon closes, and unpaid commission is still owed."
        : " You will no longer be able to manage your salon.";

  return (
    <Sheet
      visible={visible}
      title="Delete your account?"
      text={meaning + forOwner}
      confirmLabel="Delete"
      cancelLabel="Keep account"
      busy={deleting}
      disabled={!canDelete}
      error={error}
      onConfirm={remove}
      onClose={onClose}
    >
      <Field
        label="Type DELETE to confirm"
        value={word}
        onChangeText={setWord}
        placeholder="DELETE"
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!deleting}
      />
    </Sheet>
  );
}
