import React from "react";
import { StyleSheet, Text } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  useAdminFetch,
  useLoadOnFocus,
} from "../../components/admin/AdminData";
import { Conversation } from "../../components/profile/Conversation";
import { Header, Screen } from "../../components/ui/Kit";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";

export default function SupportConversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const ticket = useAdminFetch<any>(`/support/${id}`, null);

  useLoadOnFocus(ticket.load);

  const send = async (text: string) => {
    await api.post(`/support/${id}/reply`, { text });
    await ticket.load();
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/support");
  };

  const number = ticket.data?._id?.slice(-6).toUpperCase();

  return (
    <Screen>
      <Header title="HairOne support" onBack={goBack} />
      <Conversation
        ticket={ticket}
        mine={user?.role === "admin" ? "admin" : "user"}
        note={number ? `Ticket ${number}` : undefined}
        placeholder="Write a message"
        onSend={send}
        footer={
          ticket.data?.status === "closed" ? (
            <Text style={[styles.closed, { color: colors.textMuted }]}>
              This conversation is closed. Write again to reopen it.
            </Text>
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  closed: { fontSize: 14, lineHeight: 20, textAlign: "center" },
});
