import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUp } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import {
  formatChatDay,
  formatClock,
  getErrorMessage,
} from "../../utils/adminDisplay";
import type { AdminList } from "../admin/AdminData";
import { ListStates, webNoOutline } from "../ui/Kit";

type ConversationProps = {
  ticket: AdminList<any>;
  /** Whose messages stand on the right. */
  mine: "user" | "admin";
  /** A quiet line under the subject. */
  note?: string;
  footer?: React.ReactNode;
  placeholder: string;
  onSend: (text: string) => Promise<void>;
};

/** A support conversation, the same for the person asking and the admin. */
export function Conversation({
  ticket,
  mine,
  note,
  footer,
  placeholder,
  onSend,
}: ConversationProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const messages: any[] = ticket.data?.messages || [];
  const canSend = Boolean(reply.trim()) && !sending;

  const send = async () => {
    if (!canSend) return;
    const sent = reply;
    setSending(true);
    try {
      await onSend(sent.trim());
      // Keep what was typed while this was on its way.
      setReply((current) =>
        current.startsWith(sent)
          ? current.slice(sent.length).trimStart()
          : current,
      );
    } catch (e) {
      showToast(
        getErrorMessage(e, "Your message was not sent. Please try again."),
        "error",
      );
    } finally {
      setSending(false);
    }
  };

  const toEnd = () => scroll.current?.scrollToEnd({ animated: false });

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 56 : 0}
    >
      <ScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={styles.list}
        onContentSizeChange={toEnd}
        onLayout={toEnd}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ListStates list={ticket}>
          <Text
            style={[styles.subject, { color: colors.text }]}
            accessibilityRole="header"
          >
            {ticket.data?.subject}
          </Text>
          {note ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              {note}
            </Text>
          ) : null}
        </ListStates>
        {messages.map((item, index) => {
          const isMine = item.sender === mine;
          const day = formatChatDay(item.timestamp);
          const newDay =
            index === 0 || day !== formatChatDay(messages[index - 1].timestamp);
          return (
            <React.Fragment key={item._id || index}>
              {newDay ? (
                <Text style={[styles.day, { color: colors.textMuted }]}>
                  {day}
                </Text>
              ) : null}
              <View style={isMine ? styles.mine : styles.theirs}>
                <View
                  style={[
                    styles.bubble,
                    isMine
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
            </React.Fragment>
          );
        })}
        {ticket.data && footer ? (
          <View style={styles.footer}>{footer}</View>
        ) : null}
      </ScrollView>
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
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={placeholder}
            multiline
            maxLength={2000}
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
            accessibilityLabel="Send message"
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
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingBottom: 16 },
  subject: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.4,
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  note: { fontSize: 14, lineHeight: 20, paddingHorizontal: 20, marginTop: 2 },
  day: { fontSize: 13, textAlign: "center", marginTop: 20, marginBottom: 10 },
  mine: { alignItems: "flex-end", paddingLeft: 64, paddingRight: 20 },
  theirs: { alignItems: "flex-start", paddingRight: 64, paddingLeft: 20 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  message: { fontSize: 16, lineHeight: 22 },
  time: { fontSize: 12, marginTop: 4, marginBottom: 12, marginHorizontal: 6 },
  footer: { alignItems: "center", paddingTop: 12, paddingHorizontal: 20 },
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
    minWidth: 0,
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
