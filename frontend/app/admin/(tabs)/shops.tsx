import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import api from "../../../services/api";
import { Ban, PlayCircle, ShieldAlert } from "lucide-react-native";
import { FadeInView } from "../../../components/AnimatedViews";
import { RemoteImage } from "../../../components/RemoteImage";
import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminHeader,
  AdminScreen,
  AdminSummaryRow,
} from "../../../components/admin/AdminUI";
import { Spacing } from "../../../constants/Spacing";

export default function AdminShops() {
  const { colors } = useTheme();
  const router = useRouter();
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "suspended">("all");

  const [suspendModalVisible, setSuspendModalVisible] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState("");

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, []),
  );

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/shops");
      setShops(res.data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const openSuspendModal = (shopId: string) => {
    setSelectedShopId(shopId);
    setSuspendReason("");
    setSuspendModalVisible(true);
  };

  const handleSuspend = async () => {
    if (!selectedShopId || !suspendReason.trim()) return;
    try {
      await api.post(`/admin/shops/${selectedShopId}/suspend`, {
        reason: suspendReason,
      });
      Alert.alert(
        "Suspended",
        "Shop has been suspended and upcoming bookings cancelled.",
      );
      setSuspendModalVisible(false);
      fetchData();
    } catch (e) {
      Alert.alert("Error", "Failed to suspend shop");
    }
  };

  const handleReactivate = async (shopId: string) => {
    try {
      await api.post(`/admin/shops/${shopId}/activate`);
      Alert.alert("Success", "Shop reactivated successfully.");
      fetchData();
    } catch (e) {
      Alert.alert("Error", "Failed to reactivate shop.");
    }
  };

  const suspendedCount = shops.filter((shop: any) => shop.isDisabled).length;
  const activeCount = shops.length - suspendedCount;

  const filteredShops = shops.filter((shop: any) => {
    if (filter === "active") return !shop.isDisabled;
    if (filter === "suspended") return shop.isDisabled;
    return true;
  });

  const renderShop = ({ item, index }: { item: any; index: number }) => (
    <FadeInView delay={index * 40}>
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={() => router.push(`/admin/shop/${item._id}` as any)}
        activeOpacity={0.8}
      >
        <View style={styles.cardMain}>
          <RemoteImage
            uri={item.image}
            style={styles.thumb}
            resizeMode="cover"
          />
          <View style={styles.cardBody}>
            <View style={styles.titleRow}>
              <Text
                style={[styles.bizName, { color: colors.text }]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              {item.isDisabled ? (
                <Text
                  style={[styles.statusTag, { color: colors.statusDanger }]}
                >
                  Suspended
                </Text>
              ) : null}
            </View>
            <Text
              style={[styles.meta, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {item.address}
            </Text>
            <Text
              style={[styles.meta, { color: colors.textMuted }]}
              numberOfLines={1}
            >
              {item.ownerId?.name || "Unknown"}
              {item.ownerId?.phone ? ` · ${item.ownerId.phone}` : ""}
            </Text>
          </View>
          {item.isDisabled ? (
            <TouchableOpacity
              style={[
                styles.iconBtn,
                { backgroundColor: colors.statusSuccessSoft },
              ]}
              onPress={() => handleReactivate(item._id)}
            >
              <PlayCircle size={18} color={colors.statusSuccess} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.iconBtn,
                { backgroundColor: colors.statusDangerSoft },
              ]}
              onPress={() => openSuspendModal(item._id)}
            >
              <Ban size={18} color={colors.statusDanger} />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    </FadeInView>
  );

  return (
    <AdminScreen>
      <AdminHeader title="Shops" subtitle="Manage partner shops" />

      <AdminSummaryRow
        items={[
          { label: "Total", value: shops.length },
          { label: "Active", value: activeCount, tone: "success" },
          { label: "Suspended", value: suspendedCount, tone: "danger" },
        ]}
      />

      <AdminFilterTabs
        tabs={[
          { key: "all", label: "All" },
          { key: "active", label: "Active" },
          { key: "suspended", label: "Suspended" },
        ]}
        activeKey={filter}
        onChange={(key) => setFilter(key as typeof filter)}
      />

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredShops}
          renderItem={renderShop}
          keyExtractor={(item: any) => item._id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<AdminEmptyState message="No shops found" />}
        />
      )}

      <Modal
        visible={suspendModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuspendModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View
            style={[
              styles.modalContent,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <ShieldAlert size={22} color={colors.statusDanger} />
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Suspend shop
              </Text>
            </View>
            <Text style={[styles.modalSub, { color: colors.textMuted }]}>
              Hides the shop and cancels upcoming bookings. You can reactivate
              later.
            </Text>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceSoft,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
              placeholder="Reason for suspension..."
              placeholderTextColor={colors.textMuted}
              multiline
              value={suspendReason}
              onChangeText={setSuspendReason}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[
                  styles.cancelBtn,
                  { backgroundColor: colors.surfaceStrong },
                ]}
                onPress={() => setSuspendModalVisible(false)}
              >
                <Text style={{ color: colors.text, fontWeight: "700" }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.confirmSuspendBtn,
                  { backgroundColor: colors.statusDanger },
                ]}
                onPress={handleSuspend}
              >
                <Text
                  style={{ color: colors.actionOnDanger, fontWeight: "700" }}
                >
                  Suspend
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: Spacing.xxl,
  },
  card: {
    padding: Spacing.lg,
    borderRadius: Spacing.round.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  cardMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  cardBody: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bizName: {
    fontWeight: "700",
    fontSize: 16,
    flexShrink: 1,
  },
  statusTag: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  meta: {
    fontSize: 12,
    marginTop: 2,
  },
  iconBtn: {
    padding: 10,
    borderRadius: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  modalContent: {
    borderRadius: Spacing.round.xl,
    padding: Spacing.xl,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  modalSub: {
    fontSize: 13,
    marginBottom: Spacing.lg,
    lineHeight: 19,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.round.md,
    padding: Spacing.md,
    height: 96,
    textAlignVertical: "top",
    marginBottom: Spacing.lg,
  },
  modalActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  cancelBtn: {
    flex: 1,
    padding: 14,
    alignItems: "center",
    borderRadius: Spacing.round.md,
  },
  confirmSuspendBtn: {
    flex: 1,
    padding: 14,
    alignItems: "center",
    borderRadius: Spacing.round.md,
  },
});
