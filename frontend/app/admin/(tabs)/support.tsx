import React, { useMemo, useRef } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { useTheme } from "../../../context/ThemeContext";
import {
  useAdminData,
  useLoadOnFocus,
  useQueueTab,
} from "../../../components/admin/AdminData";
import {
  AdminEmpty,
  AdminHeader,
  AdminListItem,
  AdminScreen,
  AdminSegments,
  AdminStates,
  TAB_BAR_SPACE,
} from "../../../components/admin/AdminUI";
import { once } from "../../../components/ui/Kit";
import { formatAgo, needsReply } from "../../../utils/adminDisplay";

export default function AdminSupport() {
  const list = useRef<FlatList<any>>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const router = useRouter();
  const { tickets, counts } = useAdminData();
  const [tab, setTab] = useQueueTab<"reply" | "all">("reply");

  useLoadOnFocus(tickets.load);

  // Longest wait first when answering, newest first when browsing.
  const rows = useMemo(
    () =>
      tab === "reply"
        ? tickets.data.filter(needsReply).reverse()
        : tickets.data,
    [tickets.data, tab],
  );

  return (
    <AdminScreen>
      <AdminHeader title="Support" />
      <AdminSegments
        items={[
          { key: "reply", label: "Needs a reply", count: counts.support },
          { key: "all", label: "All" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <FlatList
        ref={list}
        data={tickets.loading || tickets.failed ? [] : rows}
        keyExtractor={(ticket) => ticket._id}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={tickets.refreshing}
            onRefresh={tickets.refresh}
            tintColor={colors.textMuted}
          />
        }
        ListHeaderComponent={
          <AdminStates list={tickets}>
            {rows.length ? null : tab === "reply" ? (
              <AdminEmpty
                title="Everyone has an answer"
                text="New messages from customers and owners show here."
              />
            ) : (
              <AdminEmpty title="No messages yet" />
            )}
          </AdminStates>
        }
        renderItem={({ item, index }) => {
          const last = item.messages?.[item.messages.length - 1];
          const unanswered = needsReply(item);
          return (
            <AdminListItem index={index} count={rows.length}>
              <TouchableOpacity
                style={styles.row}
                onPress={once(() =>
                  router.push(`/admin/ticket/${item._id}` as any),
                )}
                activeOpacity={0.6}
                accessibilityRole="button"
              >
                <View style={styles.top}>
                  <Text
                    style={[
                      styles.subject,
                      {
                        color: colors.text,
                        fontWeight: unanswered ? "700" : "500",
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.subject}
                  </Text>
                  <Text style={[styles.time, { color: colors.textMuted }]}>
                    {formatAgo(item.updatedAt)}
                  </Text>
                </View>
                <Text
                  style={[styles.who, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {item.userId?.name || item.userId?.phone || "Deleted account"}
                  {item.status === "closed" ? ", closed" : ""}
                </Text>
                {last?.text ? (
                  <Text
                    style={[
                      styles.preview,
                      { color: unanswered ? colors.text : colors.textMuted },
                    ]}
                    numberOfLines={2}
                  >
                    {last.sender === "admin" ? "You: " : ""}
                    {last.text}
                  </Text>
                ) : null}
              </TouchableOpacity>
            </AdminListItem>
          );
        }}
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  row: { paddingHorizontal: 16, paddingVertical: 14 },
  top: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  subject: { flex: 1, fontSize: 16 },
  time: { fontSize: 13 },
  who: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  preview: { fontSize: 14, lineHeight: 20, marginTop: 6 },
});
