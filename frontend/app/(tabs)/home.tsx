import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { Image } from "expo-image";
import * as Location from "expo-location";
import { MapPin, Search, SlidersHorizontal, X } from "lucide-react-native";

import { useAuth } from "../../context/AuthContext";
import { useLocation } from "../../context/LocationContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { ANY_DISTANCE, FilterSheet } from "../../components/home/FilterSheet";
import { formatPlace } from "../../components/home/shopText";
import Logo from "../../components/Logo";
import { ShopCard } from "../../components/ShopCard";
import { ShopCardSkeleton } from "../../components/ShopCardSkeleton";
import {
  Chip,
  ChipRow,
  Empty,
  Failed,
  Field,
  IconButton,
  PRESSED,
  Screen,
  Stale,
  TAB_BAR_SPACE,
  TextButton,
} from "../../components/ui/Kit";
import { UserAvatar } from "../../components/UserAvatar";
import api from "../../services/api";
import { toggleFavoriteShop } from "../../services/favorites";
import { rememberShopCover } from "../../utils/shopImageCache";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "hair", label: "Haircut" },
  { id: "beard", label: "Beard" },
  { id: "facial", label: "Facial" },
  { id: "spa", label: "Spa" },
];

const SHOP_TYPES: Record<string, string> = {
  Men: "male",
  Women: "female",
  Unisex: "unisex",
};

const START_DISTANCE = 10; // km
const LOGO_WIDTH = 116;

/** The value once it has stopped changing for a moment. */
function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export default function HomeScreen() {
  const list = useRef<FlatList<any>>(null);
  useScrollToTop(list);
  const router = useRouter();
  const { user, login, token } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const {
    location,
    locationName,
    isLocating,
    hasAttemptedLocation,
    refreshLocation,
  } = useLocation();

  const [shops, setShops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The question the list on screen is the answer to.
  const [answered, setAnswered] = useState<string | null>(null);
  const shownQuery = useRef("");
  const fetchSeq = useRef(0);

  const [showFilters, setShowFilters] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [category, setCategory] = useState("all");
  const [gender, setGender] = useState("All");
  const [distance, setDistance] = useState(START_DISTANCE);
  const search = useSettled(searchText.trim(), 500);
  const radius = useSettled(distance, 250);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (category !== "all") params.append("category", category);
    if (gender !== "All") params.append("type", SHOP_TYPES[gender] || "all");
    if (location) {
      params.append("lat", location.coords.latitude.toString());
      params.append("lng", location.coords.longitude.toString());
      // The end of the slider means any distance.
      if (radius < ANY_DISTANCE) params.append("radius", radius.toString());
    }
    if (search) params.append("search", search);
    return params.toString();
  }, [category, gender, location, radius, search]);

  const fetchShops = useCallback(
    async (silent = false) => {
      // Do not wait for the location; the list loads again when it is there.
      const seq = ++fetchSeq.current;
      if (!silent) setLoading(true);
      try {
        const res = await api.get(`/shops?${query}`);
        if (seq !== fetchSeq.current) return;
        const list: any[] = Array.isArray(res.data) ? res.data : [];
        setShops(list);
        shownQuery.current = query;
        setFailed(false);
        list.forEach((shop) => rememberShopCover(shop?._id, shop?.image));
        const covers = list.map((shop) => shop?.image).filter(Boolean);
        if (covers.length) Image.prefetch(covers).catch(() => {});
      } catch (e) {
        if (seq !== fetchSeq.current) return;
        if (__DEV__) console.log("Error fetching shops:", e);
        // Salons for another question would only mislead.
        if (shownQuery.current !== query) setShops([]);
        setFailed(true);
      } finally {
        if (seq === fetchSeq.current) {
          setAnswered(query);
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [query],
  );

  useFocusEffect(
    useCallback(() => {
      fetchShops(true);
    }, [fetchShops]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshLocation(true), fetchShops(true)]);
    } finally {
      setRefreshing(false);
    }
  };

  const updateLocation = async () => {
    // After a second "no" the phone does not ask again; only its settings help.
    if (Platform.OS !== "web") {
      const now = await Location.getForegroundPermissionsAsync().catch(
        () => null,
      );
      if (now && !now.granted && !now.canAskAgain) {
        Linking.openSettings().catch(() => {});
        return;
      }
    }
    await refreshLocation();
  };

  const toggleFavorite = async (shopId: string) => {
    if (!user) return;
    const before = user.favorites || [];
    const after = before.includes(shopId)
      ? before.filter((id) => id !== shopId)
      : [...before, shopId];
    try {
      // The heart changes at once and goes back if the server says no.
      if (token) login(token, { ...user, favorites: after });
      const favorites = await toggleFavoriteShop(shopId);
      if (token) login(token, { ...user, favorites });
    } catch (e) {
      if (token) login(token, { ...user, favorites: before });
      if (__DEV__) console.log("Error toggling favorite:", e);
      showToast("Could not save this salon", "error");
    }
  };

  const openShop = (shop: any) => {
    rememberShopCover(shop._id, shop.image);
    router.push({
      pathname: "/salon/[id]",
      params: {
        id: shop._id,
        name: shop.name,
        address: shop.address,
        rating: String(shop.rating ?? 0),
        reviewCount: String(shop.reviewCount || 0),
      },
    });
  };

  const changed = gender !== "All" || distance !== START_DISTANCE;
  const resetFilters = () => {
    setGender("All");
    setDistance(START_DISTANCE);
  };
  const showAll = () => {
    setSearchText("");
    setCategory("all");
    setGender("All");
    setDistance(ANY_DISTANCE);
  };

  const pending =
    answered !== query || distance !== radius || searchText.trim() !== search;
  const firstLoad = loading || !hasAttemptedLocation;
  const data = firstLoad && !refreshing ? [] : shops;
  const nearby = Boolean(location) && distance < ANY_DISTANCE;
  // A search looks everywhere, so the distance says nothing then.
  const range = nearby && !searchText.trim() ? ` · within ${distance} km` : "";
  // Follows the list on screen, so this stays until the new one is there.
  const shownRadius = answered?.match(/radius=([\d.]+)/)?.[1];
  const canLookFurther =
    data.length > 0 &&
    Boolean(shownRadius) &&
    !searchText.trim() &&
    !search;
  const locating = isLocating || !hasAttemptedLocation;
  const place = locating && !location ? "Locating..." : locationName;
  const count = shops.length;

  const emptyState = () => {
    if (firstLoad || (pending && !failed)) {
      return [1, 2, 3].map((key) => <ShopCardSkeleton key={key} />);
    }
    if (failed) {
      return (
        <Failed title="Salons did not load" onRetry={() => fetchShops()} />
      );
    }
    if (search) {
      return (
        <Empty
          title={`Nothing found for “${search}”`}
          text="Check the spelling or try another word."
          action="Clear search"
          onAction={() => setSearchText("")}
        />
      );
    }
    if (nearby || gender !== "All" || category !== "all") {
      return (
        <Empty
          title={
            gender === "All" && category === "all"
              ? `No salons within ${distance} km`
              : "No salons match"
          }
          text={
            nearby
              ? "There may be some further away."
              : "Try it with fewer filters."
          }
          action="Show all salons"
          onAction={showAll}
        />
      );
    }
    return <Empty title="No salons yet" text="New salons will show up here." />;
  };

  return (
    <Screen>
      <FlatList
        ref={list}
        data={data}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => (
          <ShopCard
            shop={item}
            onPress={() => openShop(item)}
            isFavorite={user?.favorites?.includes(item._id)}
            onToggleFavorite={toggleFavorite}
          />
        )}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tint}
          />
        }
        ListHeaderComponent={
          <>
            <View style={styles.top}>
              <View style={styles.logo}>
                <Logo width={LOGO_WIDTH} height={(LOGO_WIDTH * 200) / 512} />
              </View>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/profile")}
                activeOpacity={PRESSED}
                accessibilityRole="button"
                accessibilityLabel="Your profile"
              >
                <UserAvatar uri={user?.avatar} name={user?.name} size={44} />
              </TouchableOpacity>
            </View>

            <Text
              style={[styles.title, { color: colors.text }]}
              accessibilityRole="header"
            >
              {location ? "Salons near you" : "Find a salon"}
            </Text>
            <TouchableOpacity
              style={styles.place}
              onPress={updateLocation}
              disabled={locating}
              activeOpacity={PRESSED}
              accessibilityRole="button"
              accessibilityLabel={`${formatPlace(place)}${range}. Update location`}
            >
              <MapPin size={16} color={colors.textMuted} />
              <Text
                style={[styles.placeText, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                {formatPlace(place)}
                {range}
              </Text>
              {!location && !locating ? (
                <Text style={[styles.turnOn, { color: colors.text }]}>
                  {locationName === "Permission Denied"
                    ? "Turn on"
                    : "Try again"}
                </Text>
              ) : null}
            </TouchableOpacity>

            <View style={styles.searchRow}>
              <Field
                containerStyle={styles.search}
                left={<Search size={18} color={colors.textMuted} />}
                right={
                  searchText ? (
                    <TouchableOpacity
                      onPress={() => setSearchText("")}
                      hitSlop={14}
                      accessibilityRole="button"
                      accessibilityLabel="Clear search"
                    >
                      <X size={18} color={colors.textMuted} />
                    </TouchableOpacity>
                  ) : null
                }
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Salon or service"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel="Search salons or services"
              />
              <View>
                <IconButton
                  icon={SlidersHorizontal}
                  label={changed ? "Filters, in use" : "Filters"}
                  onPress={() => setShowFilters(true)}
                  look="outline"
                  square
                />
                {changed ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.mark,
                      {
                        backgroundColor: colors.buttonBackground,
                        borderColor: colors.card,
                      },
                    ]}
                  />
                ) : null}
              </View>
            </View>

            <ChipRow>
              {CATEGORIES.map((item) => (
                <Chip
                  key={item.id}
                  label={item.label}
                  active={category === item.id}
                  onPress={() => setCategory(item.id)}
                />
              ))}
            </ChipRow>

            <View style={styles.gap}>
              {failed && data.length > 0 ? (
                <Stale onRetry={() => fetchShops(true)} />
              ) : null}
            </View>
          </>
        }
        ListEmptyComponent={<>{emptyState()}</>}
        ListFooterComponent={
          canLookFurther ? (
            <View style={styles.further}>
              <Text style={[styles.furtherText, { color: colors.textMuted }]}>
                {`That is all within ${shownRadius} km`}
              </Text>
              <TextButton
                label={pending ? "Looking..." : "Show more salons"}
                onPress={() => setDistance(ANY_DISTANCE)}
                disabled={pending}
              />
            </View>
          ) : null
        }
      />

      <FilterSheet
        visible={showFilters}
        gender={gender}
        onGender={setGender}
        distance={distance}
        onDistance={setDistance}
        hasLocation={Boolean(location)}
        onTurnOnLocation={updateLocation}
        changed={changed}
        onReset={resetFilters}
        doneLabel={
          pending || failed || !count
            ? "Done"
            : `Show ${count} ${count === 1 ? "salon" : "salons"}`
        }
        onClose={() => setShowFilters(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: TAB_BAR_SPACE },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 64,
    paddingHorizontal: 20,
  },
  // The logo has some empty space of its own on the left.
  logo: { marginLeft: -2 },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    letterSpacing: -0.4,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  place: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  placeText: { flexShrink: 1, fontSize: 15 },
  turnOn: { fontSize: 15, fontWeight: "600", marginLeft: 6 },
  searchRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  search: { flex: 1 },
  mark: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  gap: { minHeight: 16, justifyContent: "center" },
  further: { alignItems: "center", paddingHorizontal: 20 },
  furtherText: { fontSize: 14, lineHeight: 20 },
});
