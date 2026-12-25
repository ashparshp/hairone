import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { Chip, Field } from "../ui/Kit";
import { Sheet } from "../ui/Sheet";

const SHOP_TYPES = [
  { key: "male", label: "Men" },
  { key: "female", label: "Women" },
  { key: "unisex", label: "Everyone" },
];

type Props = { visible: boolean; onClose: () => void };

/** The request to list a shop. What is typed is kept as a draft. */
export function PartnerSheet({ visible, onClose }: Props) {
  const { user, login, token, refreshUser } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [bizName, setBizName] = useState(user?.businessName || "");
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [bizAddress, setBizAddress] = useState("");
  const [bizType, setBizType] = useState("unisex");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDraftSyncing, setIsDraftSyncing] = useState(false);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [draftFailed, setDraftFailed] = useState(false);
  const [draftTry, setDraftTry] = useState(0);
  const [error, setError] = useState("");
  // The draft as the server has it, so only changes are sent.
  const savedDraft = useRef<Record<string, string>>({});
  // Once something is typed, loaded values no longer replace it.
  const formEdited = useRef(false);

  useEffect(() => {
    if (visible) setError("");
  }, [visible]);

  useEffect(() => {
    if (formEdited.current) return;
    setOwnerName(user?.name || "");
    setBizName(user?.businessName || "");
  }, [user?.name, user?.businessName]);

  useEffect(() => {
    let isMounted = true;

    const fetchDraft = async () => {
      if (!user) return;
      if (user.role === "owner" && user.myShopId) {
        setIsDraftLoaded(true);
        return;
      }

      setDraftFailed(false);
      try {
        const res = await api.get("/admin/application-draft");
        if (!isMounted || !res.data) return;

        const draft = res.data.draft || {};
        const defaults = res.data.defaults || {};

        const loaded = {
          ownerName: draft.ownerName || defaults.ownerName || user.name || "",
          businessName:
            draft.businessName ||
            draft.shopName ||
            defaults.businessName ||
            user.businessName ||
            "",
          address: draft.address || "",
          shopType: draft.shopType || "unisex",
        };
        // A type nobody chose yet still has to be sent with the application.
        savedDraft.current = { ...loaded, shopType: draft.shopType || "" };
        if (!formEdited.current) {
          setOwnerName(loaded.ownerName);
          setBizName(loaded.businessName);
          setBizAddress(loaded.address);
          setBizType(loaded.shopType);
        }
        setIsDraftLoaded(true);
      } catch {
        if (isMounted) setDraftFailed(true);
      }
    };

    fetchDraft();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id, draftTry]);

  const getDraftChanges = () => {
    const form: Record<string, string> = {
      ownerName: ownerName.trim(),
      businessName: bizName.trim(),
      address: bizAddress.trim(),
      shopType: bizType,
    };
    return Object.fromEntries(
      Object.entries(form).filter(
        ([key, value]) => value !== savedDraft.current[key],
      ),
    );
  };

  const saveDraft = async (changes: Record<string, string>) => {
    await api.put("/admin/application-draft", {
      ...changes,
      ...(changes.businessName !== undefined && {
        shopName: changes.businessName,
      }),
    });
    savedDraft.current = { ...savedDraft.current, ...changes };
  };

  useEffect(() => {
    if (!isDraftLoaded) return;
    if (!visible) return;
    if (!user) return;
    if (user.role === "owner" && user.myShopId) return;

    if (isSubmitting || !formEdited.current) return;
    const changes = getDraftChanges();
    if (!Object.keys(changes).length) return;

    const timer = setTimeout(async () => {
      try {
        setIsDraftSyncing(true);
        await saveDraft(changes);
      } catch {
        // Silent autosave failure; user can still submit explicitly.
      } finally {
        setIsDraftSyncing(false);
      }
    }, 700);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ownerName,
    bizName,
    bizAddress,
    bizType,
    visible,
    isSubmitting,
    isDraftLoaded,
    user?._id,
    user?.role,
    user?.myShopId,
  ]);

  const submit = async () => {
    const cleanBusinessName = bizName.trim();
    const cleanOwnerName = ownerName.trim();

    if (!cleanBusinessName || !cleanOwnerName) {
      setError("Please enter your name and the shop name.");
      return;
    }
    if (!bizAddress.trim()) {
      setError("Please enter the address of your shop.");
      return;
    }
    if (isSubmitting) return;
    setError("");
    setIsSubmitting(true);
    try {
      // The address and type reach the review through the draft.
      const { address, shopType } = getDraftChanges();
      if (address !== undefined || shopType !== undefined) {
        await saveDraft({
          ...(address !== undefined && { address }),
          ...(shopType !== undefined && { shopType }),
        });
      }
      const res = await api.post("/admin/apply", {
        businessName: cleanBusinessName,
        ownerName: cleanOwnerName,
      });
      if (token) login(token, res.data);
      await refreshUser();
      showToast("Application sent", "success");
      onClose();
      formEdited.current = false;
    } catch (e) {
      setError(
        getErrorMessage(e, "Your application was not sent. Try again."),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const edit = (set: (value: string) => void) => (value: string) => {
    formEdited.current = true;
    set(value);
  };

  return (
    <Sheet
      visible={visible}
      title="List your shop"
      text="Tell us about your shop. We check the details and answer here."
      confirmLabel="Send"
      busy={isSubmitting}
      error={error}
      onConfirm={submit}
      onClose={onClose}
    >
      {draftFailed ? (
        <TouchableOpacity
          style={styles.retry}
          onPress={() => setDraftTry((n) => n + 1)}
          accessibilityRole="button"
        >
          <Text style={[styles.retryText, { color: colors.statusWarning }]}>
            Your saved details did not load. Tap to try again.
          </Text>
        </TouchableOpacity>
      ) : null}
      <Field
        label="Your name"
        value={ownerName}
        onChangeText={edit(setOwnerName)}
        placeholder="Full name"
        autoComplete="name"
      />
      <Field
        label="Shop name"
        value={bizName}
        onChangeText={edit(setBizName)}
        placeholder="As it is on your sign"
      />
      <Field
        label="Shop address"
        value={bizAddress}
        onChangeText={edit(setBizAddress)}
        placeholder="Street, area and city"
        maxLength={300}
        multiline
      />
      <View>
        <Text style={[styles.label, { color: colors.text }]}>Shop for</Text>
        <View style={styles.chips}>
          {SHOP_TYPES.map(({ key, label }) => (
            <Chip
              key={key}
              label={label}
              active={bizType === key}
              onPress={() => edit(setBizType)(key)}
              style={styles.chip}
            />
          ))}
        </View>
        {/* Always there, so the sheet does not jump while saving. */}
        <Text style={[styles.saved, { color: colors.textMuted }]}>
          {isDraftSyncing
            ? "Saving draft..."
            : "What you type is saved, so you can finish later."}
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  retry: { minHeight: 44, justifyContent: "center" },
  retryText: { fontSize: 14, fontWeight: "600" },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  chips: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, minHeight: 44, borderRadius: 22, paddingHorizontal: 8 },
  saved: { fontSize: 13, lineHeight: 18, marginTop: 14 },
});
