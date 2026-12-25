import React, { useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessageSquare } from "lucide-react-native";
import {
  useAdminFetch,
  useLoadOnFocus,
} from "../../components/admin/AdminData";
import { Sheet } from "../../components/ui/Sheet";
import {
  Button,
  Empty,
  Field,
  Header,
  ListItem,
  ListStates,
  Screen,
} from "../../components/ui/Kit";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { formatAgo, getErrorMessage } from "../../utils/adminDisplay";

export default function SupportScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const tickets = useAdminFetch<any[]>("/support/my", []);

  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useLoadOnFocus(tickets.load);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile" as any);
  };

  const openForm = () => {
    setError("");
    setWriting(true);
  };

  const send = async () => {
    if (!subject.trim() || !message.trim()) {
      setError("Please fill in both fields.");
      return;
    }
    setError("");
    setSending(true);
    try {
      await api.post("/support", { subject, message });
      setWriting(false);
      setSubject("");
      setMessage("");
      tickets.load();
      showToast("Message sent", "success");
    } catch (e) {
      setError(
        getErrorMessage(e, "Your message was not sent. Please try again."),
      );
    } finally {
      setSending(false);
    }
  };

  const rows = tickets.loading || tickets.failed ? [] : tickets.data;

  return (
    <Screen>
      <Header title="Help and support" onBack={goBack} />
      <FlatList
        data={rows}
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
          <ListStates list={tickets}>
            {rows.length ? null : (
              <Empty
                icon={MessageSquare}
                title="How can we help?"
                text="Ask us about a booking, a payment or your account. Our answer shows here."
                action="Write to us"
                onAction={openForm}
              />
            )}
          </ListStates>
        }
        renderItem={({ item, index }) => {
          const last = item.messages?.[item.messages.length - 1];
          return (
            <ListItem index={index} count={rows.length}>
              <TouchableOpacity
                style={styles.row}
                onPress={() => router.push(`/support/${item._id}` as any)}
                activeOpacity={0.6}
                accessibilityRole="button"
              >
                <View style={styles.top}>
                  <Text
                    style={[styles.subject, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {item.subject}
                  </Text>
                  <Text style={[styles.time, { color: colors.textMuted }]}>
                    {formatAgo(item.updatedAt)}
                  </Text>
                </View>
                {last?.text ? (
                  <Text
                    style={[styles.preview, { color: colors.textMuted }]}
                    numberOfLines={2}
                  >
                    {last.sender === "admin" ? "HairOne: " : "You: "}
                    {last.text}
                  </Text>
                ) : null}
                {item.status === "closed" ? (
                  <Text style={[styles.time, { color: colors.textMuted }]}>
                    Closed
                  </Text>
                ) : null}
              </TouchableOpacity>
            </ListItem>
          );
        }}
      />
      {rows.length ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Button label="Write to us" onPress={openForm} />
        </View>
      ) : null}

      <Sheet
        visible={writing}
        title="Write to us"
        confirmLabel="Send"
        busy={sending}
        error={error}
        onConfirm={send}
        onClose={() => setWriting(false)}
      >
        <Field
          label="Subject"
          value={subject}
          onChangeText={setSubject}
          placeholder="For example: my last booking"
          maxLength={150}
        />
        <Field
          label="Message"
          value={message}
          onChangeText={setMessage}
          placeholder="What happened, and how can we help?"
          maxLength={2000}
          multiline
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 8, paddingBottom: 24 },
  row: { paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  top: { flexDirection: "row", alignItems: "baseline", gap: 12 },
  subject: { flex: 1, fontSize: 16, fontWeight: "600" },
  time: { fontSize: 13 },
  preview: { fontSize: 14, lineHeight: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1 },
});
