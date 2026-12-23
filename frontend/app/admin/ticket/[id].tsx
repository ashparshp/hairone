import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUp } from "lucide-react-native";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import api from "../../../services/api";
import {
  useAdminData,
  useAdminFetch,
  useLoadOnFocus,
} from "../../../components/admin/AdminData";
import {
  AdminButton,
  AdminHeader,
  AdminScreen,
  AdminStates,
  CallButton,
  webNoOutline,
} from "../../../components/admin/AdminUI";
import {
  formatChatDay,
  formatClock,
  getErrorMessage,
} from "../../../utils/adminDisplay";

export default function AdminTicket() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { tickets } = useAdminData();
  const ticket = useAdminFetch<any>(`/support/${id}`, null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const listRef = useRef<FlatList>(null);

  useLoadOnFocus(ticket.load);

  const person = ticket.data?.userId;
  const messages: any[] = ticket.data?.messages || [];
  const closed = ticket.data?.status === "closed";
  const canSend = Boolean(reply.trim()) && !sending;

  const send = async () => {
    if (!canSend) return;
    const sent = reply;
    setSending(true);
    try {
      await api.post(`/support/${id}/reply`, { text: sent.trim() });
      // Keep what was typed while this was on its way.
      setReply((current) =>
        current.startsWith(sent) ? current.slice(sent.length).trimStart() : current,
      );
      await Promise.all([ticket.load(), tickets.load()]);
    } catch (e) {
      showToast(getErrorMessage(e, "Your reply was not sent"), "error");
    } finally {
      setSending(false);
    }
  };

  const toggleClosed = async () => {
    setClosing(true);
    try {
      await api.put(`/support/${id}/status`, {
        status: closed ? "open" : "closed",
      });
      showToast(closed ? "Conversation reopened" : "Conversation closed");
      await Promise.all([ticket.load(), tickets.load()]);
    } catch (e) {
      showToast(getErrorMessage(e, "That was not saved"), "error");
    } finally {
      setClosing(false);
    }
  };

  const toEnd = () => listRef.current?.scrollToEnd({ animated: false });

  return (
    <AdminScreen>
      <AdminHeader
        title={person?.name || person?.phone || (ticket.data ? "Deleted account" : "")}
        onBack={() => router.back()}
        right={
          <View style={styles.call}>
            <CallButton phone={person?.phone} name={person?.name} />
          </View>
        }
      />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 56 : 0}
      >
        <FlatList
          ref={listRef}
          style={styles.fill}
          data={messages}
          keyExtractor={(m, index) => m._id || String(index)}
          contentContainerStyle={styles.list}
          onContentSizeChange={toEnd}
          onLayout={toEnd}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <AdminStates list={ticket}>
              <Text
                style={[styles.subject, { color: colors.text }]}
                accessibilityRole="header"
              >
                {ticket.data?.subject}
              </Text>
            </AdminStates>
          }
          ListFooterComponent={
            ticket.data ? (
              <View style={styles.footer}>
                {closed ? (
                  <Text style={[styles.closed, { color: colors.textMuted }]}>
                    Closed. It opens again if they write back.
                  </Text>
                ) : null}
                <AdminButton
                  label={closed ? "Reopen" : "Close conversation"}
                  kind="outline"
                  onPress={toggleClosed}
                  busy={closing}
                  style={styles.close}
                />
              </View>
            ) : null
          }
          renderItem={({ item, index }) => {
            const mine = item.sender === "admin";
            const day = formatChatDay(item.timestamp);
            const newDay =
              index === 0 ||
              day !== formatChatDay(messages[index - 1].timestamp);
            return (
              <>
                {newDay ? (
                  <Text style={[styles.day, { color: colors.textMuted }]}>
                    {day}
                  </Text>
                ) : null}
                <View style={mine ? styles.mine : styles.theirs}>
                  <View
                    style={[
                      styles.bubble,
                      mine
                        ? { backgroundColor: colors.surfaceStrong }
                        : {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                            borderWidth: 1,
                          },
                    ]}
                  >
                    <Text
                      style={[styles.message, { color: colors.text }]}
                      selectable
                    >
                      {item.text}
                    </Text>
                  </View>
                  <Text style={[styles.time, { color: colors.textMuted }]}>
                    {formatClock(item.timestamp)}
                  </Text>
                </View>
              </>
            );
          }}
        />
        {ticket.data ? (
          <View
            style={[
              styles.composer,
              {
                backgroundColor: colors.background,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <TextInput
              style={[
                styles.input,
                webNoOutline,
                {
                  color: colors.text,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
              value={reply}
              onChangeText={setReply}
              placeholder="Write a reply"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Write a reply"
              multiline
            />
            <TouchableOpacity
              style={[
                styles.send,
                { backgroundColor: colors.buttonBackground },
                !canSend && !sending && styles.sendOff,
              ]}
              onPress={send}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel="Send reply"
              accessibilityState={{ disabled: !canSend, busy: sending }}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.buttonText} />
              ) : (
                <ArrowUp size={22} color={colors.buttonText} />
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  call: { marginRight: -4 },
  list: { paddingBottom: 16 },
  subject: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.4,
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  day: { fontSize: 13, textAlign: "center", marginTop: 20, marginBottom: 10 },
  mine: { alignItems: "flex-end", paddingLeft: 64, paddingRight: 20 },
  theirs: { alignItems: "flex-start", paddingRight: 64, paddingLeft: 20 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  message: { fontSize: 16, lineHeight: 22 },
  time: { fontSize: 12, marginTop: 4, marginBottom: 12, marginHorizontal: 6 },
  footer: { alignItems: "center", paddingTop: 12 },
  closed: { fontSize: 14, marginBottom: 10 },
  close: { minHeight: 44 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 130,
    borderRadius: 23,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOff: { opacity: 0.35 },
});
