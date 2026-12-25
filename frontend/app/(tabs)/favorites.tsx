import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { ChevronRight, Heart } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { Rating } from "../../components/home/Rating";
import { RemoteImage } from "../../components/RemoteImage";
import {
  Empty,
  Failed,
  Header,
  ListItem,
  ListSkeleton,
  once,
  Screen,
  Stale,
  TAB_BAR_SPACE,
} from "../../components/ui/Kit";
import { getFavoriteShops } from "../../services/favorites";
import { rememberShopCover } from "../../utils/shopImageCache";
import { Shop } from "../../types";

export default function FavoritesScreen() {
  const list = useRef<FlatList<any>>(null);
  useScrollToTop(list);
  const router = useRouter();
  const { colors } = useTheme();
  const [favorites, setFavorites] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // After the first time the list stays on screen while it loads again.
  const loadedOnce = useRef(false);

  const fetchFavorites = useCallback(async () => {
    if (!loadedOnce.current) setLoading(true);
    try {
      setFavorites(await getFavoriteShops());
      setLoadError(false);
      loadedOnce.current = true;
    } catch (e) {
      if (__DEV__) console.log("Error fetching favorites:", e);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchFavorites();
    }, [fetchFavorites]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchFavorites();
  };

  const openShop = (item: Shop) => {
    rememberShopCover(item._id, item.image);
    router.push({
      pathname: "/salon/[id]",
      params: {
        id: item._id,
        name: item.name,
        address: item.address,
        rating: String(item.rating ?? 0),
        reviewCount: String((item as any).reviewCount || 0),
      },
    });
  };

  const renderItem = ({ item, index }: { item: Shop; index: number }) => (
    <ListItem index={index} count={favorites.length}>
      <TouchableOpacity
        style={styles.row}
        onPress={once(() => openShop(item))}
        activeOpacity={0.6}
        accessibilityRole="button"
      >
        <RemoteImage
          uri={item.image}
          recyclingKey={item._id}
          style={[styles.image, { backgroundColor: colors.surfaceStrong }]}
          resizeMode="cover"
        />
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {item.name}
          </Text>
          <Text
            style={[styles.address, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {item.address}
          </Text>
          <Rating
            rating={item.rating}
            count={(item as any).reviewCount}
          />
        </View>
        <ChevronRight size={18} color={colors.iconInactive} />
      </TouchableOpacity>
    </ListItem>
  );

  return (
    <Screen>
      <Header title="Saved" />
      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <FlatList
          ref={list}
          data={favorites}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.tint}
            />
          }
          ListHeaderComponent={
            loadError && favorites.length ? (
              <Stale onRetry={fetchFavorites} />
            ) : null
          }
          ListEmptyComponent={
            loadError ? (
              <Failed
                title="Your saved salons did not load"
                onRetry={fetchFavorites}
              />
            ) : (
              <Empty
                icon={Heart}
                title="No saved salons yet"
                text="Tap the heart on a salon to find it here quickly."
                action="Find a salon"
                onAction={() => router.push("/(tabs)/home")}
              />
            )
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: TAB_BAR_SPACE },
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  image: { width: 76, height: 76, borderRadius: 14 },
  info: { flex: 1, gap: 2 },
  name: { fontSize: 16, lineHeight: 21, fontWeight: "600" },
  address: { fontSize: 14, lineHeight: 20 },
});
