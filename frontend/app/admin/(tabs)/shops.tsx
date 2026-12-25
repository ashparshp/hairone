import React, { useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { useTheme } from "../../../context/ThemeContext";
import {
  useAdminFetch,
  useLoadOnFocus,
} from "../../../components/admin/AdminData";
import {
  AdminEmpty,
  AdminHeader,
  AdminListItem,
  AdminRow,
  AdminScreen,
  AdminSearch,
  AdminSegments,
  AdminStates,
  TAB_BAR_SPACE,
} from "../../../components/admin/AdminUI";
import { RemoteImage } from "../../../components/RemoteImage";

export default function AdminShops() {
  const list = useRef<FlatList<any>>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const router = useRouter();
  const shops = useAdminFetch<any[]>("/admin/shops", []);
  const [filter, setFilter] = useState<"all" | "live" | "suspended">("all");
  const [search, setSearch] = useState("");

  useLoadOnFocus(shops.load);

  const suspended = shops.data.filter((shop) => shop.isDisabled).length;

  const rows = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return shops.data.filter((shop) => {
      if (filter === "live" && shop.isDisabled) return false;
      if (filter === "suspended" && !shop.isDisabled) return false;
      const text = [
        shop.name,
        shop.address,
        shop.ownerId?.name,
        shop.ownerId?.phone,
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [shops.data, filter, search]);

  const empty = search.trim()
    ? { title: `No shop matches “${search.trim()}”` }
    : filter === "suspended"
      ? { title: "No suspended shops" }
      : {
          title: "No shops yet",
          text: "Shops show here once an approved owner sets one up.",
        };

  return (
    <AdminScreen>
      <AdminHeader title="Shops" />
      <AdminSearch
        value={search}
        onChange={setSearch}
        placeholder="Shop, area, owner or phone"
      />
      <AdminSegments
        items={[
          { key: "all", label: "All", count: shops.data.length },
          { key: "live", label: "Live", count: shops.data.length - suspended },
          { key: "suspended", label: "Suspended", count: suspended },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <FlatList
        ref={list}
        data={shops.loading || shops.failed ? [] : rows}
        keyExtractor={(shop) => shop._id}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={shops.refreshing}
            onRefresh={shops.refresh}
            tintColor={colors.textMuted}
          />
        }
        ListHeaderComponent={
          <AdminStates list={shops}>
            {rows.length ? null : <AdminEmpty {...empty} />}
          </AdminStates>
        }
        renderItem={({ item, index }) => (
          <AdminListItem index={index} count={rows.length}>
            <AdminRow
              title={item.name}
              titleLines={2}
              subtitle={item.address}
              note={
                item.isDisabled
                  ? "Suspended"
                  : item.ownerId?.name || item.ownerId?.phone
              }
              noteTone={item.isDisabled ? "danger" : "muted"}
              left={<RemoteImage uri={item.image} style={styles.thumb} />}
              onPress={() => router.push(`/admin/shop/${item._id}` as any)}
            />
          </AdminListItem>
        )}
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  thumb: { width: 52, height: 52, borderRadius: 12 },
});
