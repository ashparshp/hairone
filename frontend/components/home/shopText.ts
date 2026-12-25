/** "300 m", "1.2 km", "14 km". */
export const formatDistance = (km?: number | null): string => {
  if (typeof km !== "number") return "";
  if (km < 0.1) return "Under 100 m";
  if (km < 0.95) return `${Math.round(km * 10) * 100} m`;
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km)} km`;
};

const TYPES: Record<string, string> = {
  male: "Men",
  female: "Women",
  unisex: "Unisex",
};

export const formatShopType = (type?: string): string =>
  TYPES[(type || "unisex").toLowerCase()] || "Unisex";

/** "4.6", or an empty text while nobody has rated the salon. */
export const formatRating = (rating?: number | string | null): string => {
  const value = Number(rating);
  return value > 0 ? value.toFixed(1) : "";
};

/** Leaves out the country, and says it in words when there is no place. */
export const formatPlace = (name: string): string => {
  const known: Record<string, string> = {
    "Locating...": "Finding your location",
    "Permission Denied": "Location is off",
    "Location Unavailable": "Location not found",
    "Current Location": "Current location",
  };
  return known[name] || name.replace(/,\s*([A-Z]{2})?$/, "");
};
