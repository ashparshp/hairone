import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useTheme } from "../../context/ThemeContext";
import { FormPage } from "../../components/shop/FormPage";
import { BookingRules, ShopProfile } from "../../components/shop/ShopFields";
import { useServices } from "../../components/shop/useServices";
import {
  shopFormData,
  shopToForm,
  useShopForm,
} from "../../components/shop/useShopForm";
import {
  Button,
  Failed,
  ListSkeleton,
  Segments,
} from "../../components/ui/Kit";
import { Sheet } from "../../components/ui/Sheet";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { readBookingRules } from "../../utils/input";
import { getMyShopId } from "../../utils/shop";

type Tab = "details" | "rules" | "services";

const TABS: { key: Tab; label: string }[] = [
  { key: "details", label: "Details" },
  { key: "rules", label: "Rules" },
  { key: "services", label: "Services" },
];

const DRAFT_TEXT = {
  none: "You can change all of this later.",
  saving: "Saving draft…",
  saved: "Draft saved. You can finish it later.",
};

export default function CreateShopScreen() {
  const router = useRouter();
  const { user, login, token, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const myShopId = getMyShopId(user);

  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("details");
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const scroll = useRef<ScrollView>(null);
  // Only a shop that surely has none is asked for its first barber.
  const [hasBarber, setHasBarber] = useState(true);
  const [askLocation, setAskLocation] = useState(false);
  // Asked once; a second try after an error goes straight on.
  const withoutLocation = useRef(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draft, setDraft] = useState<keyof typeof DRAFT_TEXT>("none");

  const shopForm = useShopForm();
  const { form, change, load, keep, dirty } = shopForm;
  const services = useServices(shop, (next) =>
    setShop((current: any) => ({ ...current, ...next })),
  );

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setDraftHydrated(false);
    fetchShop();
  }, [user?._id, myShopId]);

  // Also after coming back from adding a barber.
  useFocusEffect(
    useCallback(() => {
      if (!myShopId) return;
      api
        .get(`/shops/${myShopId}`)
        .then((res) => setHasBarber(res.data.barbers?.length > 0))
        .catch(() => {});
    }, [myShopId]),
  );

  useEffect(() => {
    if (!draftHydrated) return;
    if (shop || myShopId) return;

    const payload: any = {
      shopName: form.name.trim(),
      businessName: form.name.trim(),
      address: form.address.trim(),
      shopType: form.type,
      autoApproveBookings: form.autoApprove,
      ...readBookingRules(form.bufferTime, form.minNotice, form.maxNotice),
    };

    if (form.coords) {
      payload.coordinates = { lat: form.coords.lat, lng: form.coords.lng };
    }

    if (
      !payload.shopName &&
      !payload.address &&
      !payload.coordinates &&
      !payload.bufferTime &&
      !payload.minBookingNotice &&
      !payload.maxBookingNotice
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setDraft("saving");
        await api.put("/admin/application-draft", payload);
        setDraft("saved");
        // The photo is not part of a draft.
        keep({ ...form, image: null });
      } catch {
        // Creating the shop works without a saved draft.
        setDraft("none");
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [draftHydrated, shop, form, keep, myShopId]);

  const fetchShop = async () => {
    setLoadFailed(false);
    try {
      if (myShopId) {
        const res = await api.get(`/shops/${myShopId}`);
        setShop(res.data.shop);
        load(shopToForm(res.data.shop));
        return;
      }

      const res = await api.get("/admin/application-draft");
      const saved = res.data?.draft || {};
      const defaults = res.data?.defaults || {};
      load({
        ...form,
        name:
          saved.shopName ||
          saved.businessName ||
          defaults.businessName ||
          user?.businessName ||
          "",
        address: saved.address || form.address,
        coords:
          saved.coordinates?.lat && saved.coordinates?.lng
            ? { lat: saved.coordinates.lat, lng: saved.coordinates.lng }
            : form.coords,
        type: saved.shopType || form.type,
        bufferTime: String(saved.bufferTime ?? form.bufferTime),
        minNotice: String(saved.minBookingNotice ?? form.minNotice),
        maxNotice: String(saved.maxBookingNotice ?? form.maxNotice),
        autoApprove: saved.autoApproveBookings ?? form.autoApprove,
      });
      // Only now: saving before this would replace the draft with an empty form.
      setDraftHydrated(true);
    } catch (e) {
      console.log(e);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const errors = {
    name: shop || form.name.trim() ? undefined : "Shop name cannot be empty",
    address: form.address.trim() ? undefined : "Address cannot be empty",
  };

  const submit = () => {
    setTried(true);
    if (errors.name || errors.address) {
      setTab("details");
      scroll.current?.scrollTo({ y: 0 });
      return;
    }
    if (!shop && !form.coords && !withoutLocation.current) {
      setAskLocation(true);
      return;
    }
    saveShop();
  };

  const saveShop = async () => {
    const rules = readBookingRules(
      form.bufferTime,
      form.minNotice,
      form.maxNotice,
    );
    if (!rules) {
      return showToast("Enter the booking rules as whole numbers", "error");
    }
    const asForm = { headers: { "Content-Type": "multipart/form-data" } };
    setSaving(true);

    try {
      const formData = shopFormData(form, rules, shop?.image);

      if (shop?._id) {
        const res = await api.put(`/shops/${shop._id}`, formData, asForm);
        setShop(res.data);
        const kept = {
          bufferTime: String(rules.bufferTime),
          minNotice: String(rules.minBookingNotice),
          maxNotice: String(rules.maxBookingNotice),
          // The photo has its own address now and is not sent again.
          image: res.data.image || form.image,
        };
        change(kept);
        keep({ ...form, ...kept });
        showToast("Shop details updated", "success");
      } else {
        formData.append("name", form.name);
        const res = await api.post("/shops", formData, asForm);
        const newShop = res.data;
        setShop(newShop);
        keep(form);

        if (user && token) {
          login(token, {
            ...user,
            role: "owner",
            myShopId: newShop._id,
            businessName: form.name.trim() || user.businessName,
            applicationStatus: "approved",
          });
        }

        await refreshUser();
        setTab("services");
        showToast("Shop created. Now add your services.", "success");
      }
    } catch (e) {
      console.log("Save Shop Error:", e);
      showToast(getErrorMessage(e, "Failed to save shop details."), "error");
    } finally {
      setSaving(false);
    }
  };

  const title = shop || myShopId ? "Manage shop" : "Create shop";

  if (loading || loadFailed) {
    return (
      <FormPage title={title} onBack={() => router.back()}>
        {loading ? (
          <ListSkeleton />
        ) : (
          <Failed
            title="Your shop details did not load"
            onRetry={() => {
              setLoading(true);
              fetchShop();
            }}
          />
        )}
      </FormPage>
    );
  }

  const profile = (
    <ShopProfile
      shopForm={shopForm}
      savedCoords={shop?.coordinates}
      nameLocked={Boolean(shop)}
      errors={tried ? errors : undefined}
    />
  );

  return (
    <>
      <FormPage
        title={title}
        onBack={() => router.back()}
        dirty={dirty}
        scroll={scroll}
        top={
          shop ? <Segments items={TABS} value={tab} onChange={setTab} /> : null
        }
        footer={
          shop && tab === "services" ? (
            hasBarber || !shop.services?.length ? (
              <Button label="Add service" onPress={services.add} />
            ) : (
              <View style={styles.next}>
                <Button
                  label="Add service"
                  kind="plain"
                  onPress={services.add}
                  style={styles.nextButton}
                />
                <Button
                  label="Next: add a barber"
                  onPress={() => router.push("/salon/manage-barber" as any)}
                  style={styles.nextButton}
                />
              </View>
            )
          ) : (
            <Button
              label={shop ? "Save changes" : "Create shop"}
              onPress={submit}
              busy={saving}
            />
          )
        }
      >
        {!shop ? (
          <>
            <Text style={[styles.draft, { color: colors.textMuted }]}>
              {DRAFT_TEXT[draft]}
            </Text>
            {profile}
          </>
        ) : tab === "details" ? (
          profile
        ) : tab === "rules" ? (
          <BookingRules shopForm={shopForm} />
        ) : (
          services.list
        )}
      </FormPage>
      {services.sheet}
      <Sheet
        visible={askLocation}
        title="Create without a location?"
        text="Customers searching nearby will not find your shop. Tap Use GPS location at the shop to add it, now or later."
        cancelLabel="Back"
        confirmLabel="Create anyway"
        onConfirm={() => {
          withoutLocation.current = true;
          setAskLocation(false);
          saveShop();
        }}
        onClose={() => setAskLocation(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: "row", gap: 10 },
  nextButton: { flexGrow: 1, flexShrink: 1, paddingHorizontal: 8 },
  draft: { fontSize: 14, marginHorizontal: 20, marginBottom: 14 },
});
