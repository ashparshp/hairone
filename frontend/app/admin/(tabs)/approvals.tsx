import React, { useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useScrollToTop } from "@react-navigation/native";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import api from "../../../services/api";
import {
  useAdminData,
  useAdminFetch,
  useLoadOnFocus,
  useQueueTab,
} from "../../../components/admin/AdminData";
import {
  AdminButton,
  AdminEmpty,
  AdminHeader,
  AdminListItem,
  AdminRow,
  AdminScreen,
  AdminSegments,
  AdminStates,
  CallButton,
  TAB_BAR_SPACE,
  useToneColor,
  type Tone,
} from "../../../components/admin/AdminUI";
import { AdminSheet } from "../../../components/admin/AdminSheet";
import {
  formatAgo,
  formatDate,
  getErrorMessage,
} from "../../../utils/adminDisplay";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  suspended: { label: "Suspended", tone: "danger" },
};

const SHOP_TYPES: Record<string, string> = {
  male: "Men's salon",
  female: "Women's salon",
  unisex: "Unisex salon",
};

const shopName = (item: any) =>
  item?.businessName || item?.partnerDraft?.businessName || "Unnamed shop";

export default function AdminRequests() {
  const list = useRef<any>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const { showToast } = useToast();
  const { requests } = useAdminData();
  const reviewed = useAdminFetch<any[]>(
    "/admin/applications?status=history",
    [],
  );
  const [tab, setTab] = useQueueTab<"waiting" | "reviewed">("waiting");

  const [asking, setAsking] = useState<{
    action: "approve" | "reject";
    item: any;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLoadOnFocus(requests.load, reviewed.load);

  const ask = (action: "approve" | "reject", item: any) => {
    setAsking({ action, item });
    setReason("");
    setError("");
    setOpen(true);
  };

  const submit = async () => {
    if (!asking) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/admin/process", {
        userId: asking.item._id,
        action: asking.action,
        reason: reason.trim() || undefined,
      });
      setOpen(false);
      showToast(
        `${shopName(asking.item)} ${asking.action === "approve" ? "approved" : "rejected"}`,
      );
      await Promise.all([requests.load(), reviewed.load()]);
    } catch (e) {
      setError(getErrorMessage(e, "That did not go through. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const rejecting = asking?.action === "reject";

  return (
    <AdminScreen>
      <AdminHeader title="Requests" />
      <AdminSegments
        items={[
          { key: "waiting", label: "Waiting", count: requests.data.length },
          { key: "reviewed", label: "Reviewed" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "waiting" ? (
        <ScrollView
          ref={list}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={requests.refreshing}
              onRefresh={requests.refresh}
              tintColor={colors.textMuted}
            />
          }
        >
          <AdminStates list={requests}>
            {requests.data.length ? (
              requests.data.map((item) => (
                <RequestCard
                  key={item._id}
                  item={item}
                  onApprove={() => ask("approve", item)}
                  onReject={() => ask("reject", item)}
                />
              ))
            ) : (
              <AdminEmpty
                title="No requests waiting"
                text="When someone asks to list their shop, it shows here."
              />
            )}
          </AdminStates>
        </ScrollView>
      ) : (
        <FlatList
          ref={list}
          data={reviewed.loading || reviewed.failed ? [] : reviewed.data}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={reviewed.refreshing}
              onRefresh={reviewed.refresh}
              tintColor={colors.textMuted}
            />
          }
          ListHeaderComponent={
            <AdminStates list={reviewed}>
              {reviewed.data.length ? null : (
                <AdminEmpty title="Nothing reviewed yet" />
              )}
            </AdminStates>
          }
          renderItem={({ item, index }) => {
            const status = STATUS[item.applicationStatus];
            const why =
              item.applicationStatus === "rejected"
                ? item.applicationRejectionReason
                : item.applicationStatus === "suspended"
                  ? item.suspensionReason
                  : undefined;
            return (
              <AdminListItem index={index} count={reviewed.data.length}>
                <AdminRow
                  title={shopName(item)}
                  subtitle={[item.name, item.phone].filter(Boolean).join(", ")}
                  note={why}
                  right={
                    <View style={styles.outcome}>
                      <Text
                        style={[
                          styles.outcomeText,
                          { color: toneColor(status?.tone) },
                        ]}
                      >
                        {status?.label || item.applicationStatus}
                      </Text>
                      {/* A suspended shop keeps the date it was approved. */}
                      {item.applicationStatus === "suspended" ? null : (
                        <Text style={[styles.date, { color: colors.textMuted }]}>
                          {formatDate(item.applicationReviewedAt)}
                        </Text>
                      )}
                    </View>
                  }
                />
              </AdminListItem>
            );
          }}
        />
      )}

      <AdminSheet
        visible={open}
        title={
          asking
            ? `${rejecting ? "Reject" : "Approve"} ${shopName(asking.item)}?`
            : ""
        }
        text={
          rejecting
            ? "They can apply again later."
            : asking?.item.myShopId
              ? "Their shop goes back online for customers right away."
              : "They become a shop owner and can set up their shop right away."
        }
        confirmLabel={rejecting ? "Reject" : "Approve"}
        busy={busy}
        error={error}
        input={
          rejecting
            ? {
                label: "Reason, shown to them (optional)",
                value: reason,
                onChange: setReason,
                placeholder: "For example: the address is missing",
                multiline: true,
                maxLength: 200,
              }
            : undefined
        }
        onConfirm={submit}
        onClose={() => setOpen(false)}
      />
    </AdminScreen>
  );
}

function RequestCard({
  item,
  onApprove,
  onReject,
}: {
  item: any;
  onApprove: () => void;
  onReject: () => void;
}) {
  const { colors } = useTheme();
  const type = SHOP_TYPES[item.partnerDraft?.shopType];
  const address = item.partnerDraft?.address;
  const sent = formatAgo(item.applicationSubmittedAt);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardText}>
          <Text style={[styles.name, { color: colors.text }]}>
            {shopName(item)}
          </Text>
          <Text style={[styles.line, { color: colors.textMuted }]}>
            {[item.name, item.phone].filter(Boolean).join(", ")}
          </Text>
        </View>
        <CallButton phone={item.phone} name={item.name} />
      </View>
      {address || type ? (
        <Text style={[styles.line, styles.gap, { color: colors.text }]}>
          {[type, address].filter(Boolean).join(", ")}
        </Text>
      ) : null}
      {item.suspensionReason ? (
        <Text
          style={[styles.line, styles.gap, { color: colors.statusWarning }]}
        >
          Suspended before: {item.suspensionReason}
        </Text>
      ) : null}
      {sent ? (
        <Text style={[styles.line, styles.gap, { color: colors.textMuted }]}>
          Sent {sent.charAt(0).toLowerCase() + sent.slice(1)}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <AdminButton
          label="Reject"
          kind="plain"
          onPress={onReject}
          style={styles.action}
        />
        <AdminButton label="Approve" onPress={onApprove} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  outcome: { alignItems: "flex-end" },
  outcomeText: { fontSize: 14, fontWeight: "600" },
  date: { fontSize: 13, marginTop: 2 },
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  cardText: { flex: 1 },
  name: { fontSize: 18, fontWeight: "700", letterSpacing: -0.2 },
  line: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  gap: { marginTop: 8 },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  action: { flex: 1 },
});
