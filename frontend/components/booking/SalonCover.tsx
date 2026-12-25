import React from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronLeft, ChevronRight, Heart, MapPin, Star } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { RemoteImage } from "../RemoteImage";

type SalonCoverProps = {
  shopId: string;
  /** Missing until the salon has loaded. */
  shop: {
    name?: string;
    address?: string;
    image?: string;
    rating?: number;
    reviewCount?: number;
  } | null;
  isSaved: boolean;
  onBack: () => void;
  onToggleSaved: () => void;
  onOpenMap: () => void;
};

const BUTTON_TOP = 8;
const BUTTON_SIZE = 44;

/** The salon's photo with its name on it. Grows when the name needs two lines. */
export function SalonCover({
  shopId,
  shop,
  isSaved,
  onBack,
  onToggleSaved,
  onOpenMap,
}: SalonCoverProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const top = insets.top + BUTTON_TOP;
  const minHeight = Math.min(250, Math.max(190, height * 0.29)) + insets.top;
  const reviews = shop?.reviewCount || 0;

  return (
    <View
      style={[
        styles.cover,
        {
          minHeight,
          paddingTop: top + BUTTON_SIZE + 16,
          backgroundColor: colors.surfaceStrong,
        },
      ]}
    >
      {shop ? (
        <RemoteImage
          uri={shop.image}
          recyclingKey={shopId}
          priority="high"
          transition={0}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.surfaceStrong },
          ]}
          resizeMode="cover"
        />
      ) : null}
      {shop ? (
        <LinearGradient
          colors={["rgba(0,0,0,0.25)", "rgba(0,0,0,0.78)"]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <TouchableOpacity
        style={[styles.round, { top, left: 20 }]}
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <ChevronLeft color="white" size={24} style={styles.backIcon} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.round, { top, right: 20 }]}
        onPress={onToggleSaved}
        accessibilityRole="button"
        accessibilityLabel="Save this salon"
        accessibilityState={{ selected: isSaved }}
      >
        <Heart size={22} color="white" fill={isSaved ? "white" : "transparent"} />
      </TouchableOpacity>

      {shop?.name ? (
        <>
          <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
            {shop.name}
          </Text>
          <View style={styles.rating}>
            {shop.rating ? (
              <Star
                size={15}
                color={colors.ratingStar}
                fill={colors.ratingStar}
              />
            ) : null}
            <Text style={styles.ratingText}>
              {shop.rating
                ? `${shop.rating} (${reviews} ${reviews === 1 ? "review" : "reviews"})`
                : "New"}
            </Text>
          </View>
          {shop.address ? (
            <TouchableOpacity
              style={styles.address}
              onPress={onOpenMap}
              accessibilityRole="link"
              accessibilityHint="Opens the map"
            >
              <MapPin size={15} color="white" style={styles.icon} />
              <Text style={styles.addressText} numberOfLines={2}>
                {shop.address}
              </Text>
              <ChevronRight size={16} color="white" style={styles.icon} />
            </TouchableOpacity>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    justifyContent: "flex-end",
    paddingHorizontal: 20,
    paddingBottom: 8,
    overflow: "hidden",
  },
  round: {
    position: "absolute",
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  // The arrow looks off-centre in a circle without this.
  backIcon: { marginLeft: -2 },
  name: {
    color: "white",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "bold",
    letterSpacing: -0.4,
  },
  rating: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  ratingText: { color: "white", fontSize: 14, fontWeight: "600" },
  address: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 6,
    paddingVertical: 6,
  },
  // A long address must not squeeze the icons.
  icon: { flexShrink: 0 },
  addressText: { color: "white", fontSize: 14, lineHeight: 19, flexShrink: 1 },
});
