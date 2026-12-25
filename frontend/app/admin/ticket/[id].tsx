import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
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
  CallButton,
} from "../../../components/admin/AdminUI";
import { Conversation } from "../../../components/profile/Conversation";
import { getErrorMessage } from "../../../utils/adminDisplay";

export default function AdminTicket() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { tickets } = useAdminData();
  const ticket = useAdminFetch<any>(`/support/${id}`, null);
  const [closing, setClosing] = useState(false);

  useLoadOnFocus(ticket.load);

  const person = ticket.data?.userId;
  const closed = ticket.data?.status === "closed";

  const send = async (text: string) => {
    await api.post(`/support/${id}/reply`, { text });
    await Promise.all([ticket.load(), tickets.load()]);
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

  return (
    <AdminScreen>
      <AdminHeader
        title={
          person?.name || person?.phone || (ticket.data ? "Deleted account" : "")
        }
        onBack={() => router.back()}
        right={
          <View style={styles.call}>
            <CallButton phone={person?.phone} name={person?.name} />
          </View>
        }
      />
      <Conversation
        ticket={ticket}
        mine="admin"
        placeholder="Write a reply"
        onSend={send}
        footer={
          <>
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
          </>
        }
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  call: { marginRight: -4 },
  closed: { fontSize: 14, marginBottom: 10 },
  close: { minHeight: 44 },
});
