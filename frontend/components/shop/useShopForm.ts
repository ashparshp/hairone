import { useState } from "react";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { useToast } from "../../context/ToastContext";
import type { DEFAULT_RULES } from "../../utils/input";

export type ShopType = "male" | "female" | "unisex";

export type ShopFormValues = {
  name: string;
  address: string;
  coords: { lat: number; lng: number } | null;
  type: ShopType;
  image: string | null;
  bufferTime: string;
  minNotice: string;
  maxNotice: string;
  autoApprove: boolean;
  onlyEarliest: boolean;
};

const EMPTY: ShopFormValues = {
  name: "",
  address: "",
  coords: null,
  type: "unisex",
  image: null,
  bufferTime: "0",
  minNotice: "60",
  maxNotice: "30",
  autoApprove: true,
  onlyEarliest: false,
};

export const shopToForm = (shop: any): ShopFormValues => ({
  name: shop.name || "",
  address: shop.address || "",
  coords: shop.coordinates?.lat ? shop.coordinates : null,
  type: shop.type || EMPTY.type,
  image: shop.image || null,
  bufferTime: String(shop.bufferTime ?? EMPTY.bufferTime),
  minNotice: String(shop.minBookingNotice ?? EMPTY.minNotice),
  maxNotice: String(shop.maxBookingNotice ?? EMPTY.maxNotice),
  autoApprove: shop.autoApproveBookings !== false,
  onlyEarliest: shop.blockCustomBookings || false,
});

/** What both shop screens send. Name and "only earliest" are added by the screen. */
export const shopFormData = (
  form: ShopFormValues,
  rules: typeof DEFAULT_RULES,
  savedImage?: string | null,
) => {
  const data = new FormData();
  data.append("address", form.address);
  data.append("type", form.type);
  data.append("bufferTime", String(rules.bufferTime));
  data.append("minBookingNotice", String(rules.minBookingNotice));
  data.append("maxBookingNotice", String(rules.maxBookingNotice));
  data.append("autoApproveBookings", String(form.autoApprove));
  if (form.coords) {
    data.append("lat", String(form.coords.lat));
    data.append("lng", String(form.coords.lng));
  }
  if (form.image && form.image !== savedImage) {
    data.append("image", imagePart(form.image, "shop-image.jpg") as any);
  }
  return data;
};

/** A photo from the phone as a part of a form. */
export const imagePart = (uri: string, fallbackName: string) => {
  const name = uri.split("/").pop() || fallbackName;
  const ending = /\.(\w+)$/.exec(name);
  return { uri, name, type: ending ? `image/${ending[1]}` : "image/jpeg" };
};

export function useShopForm() {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY);
  // The form as the server has it.
  const [kept, keep] = useState(EMPTY);
  const dirty = JSON.stringify(form) !== JSON.stringify(kept);
  const [locating, setLocating] = useState(false);
  const change = (patch: Partial<ShopFormValues>) =>
    setForm((current) => ({ ...current, ...patch }));

  const load = (values: ShopFormValues) => {
    setForm(values);
    keep(values);
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.6,
    });
    if (!result.canceled) change({ image: result.assets[0].uri });
  };

  const findLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showToast("Allow location access to use this feature.", "error");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = coords;
      change({ coords: { lat: latitude, lng: longitude } });

      // An address that was typed is better than the one looked up.
      if (form.address.trim()) return;
      const [place] = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      }).catch(() => []);
      const found = [
        place?.street,
        place?.city,
        place?.region,
        place?.postalCode,
      ]
        .filter(Boolean)
        .join(", ");
      if (found) {
        setForm((current) =>
          current.address.trim() ? current : { ...current, address: found },
        );
      } else showToast("Location found. Please type the address.", "info");
    } catch (e) {
      console.log(e);
      showToast("Could not fetch location", "error");
    } finally {
      setLocating(false);
    }
  };

  return {
    form,
    change,
    load,
    keep,
    dirty,
    pickImage,
    findLocation,
    locating,
  };
}

export type ShopForm = ReturnType<typeof useShopForm>;
