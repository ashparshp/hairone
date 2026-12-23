import { useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";

type Settings = { whatsapp: boolean; haircuts: boolean };
type Changes = Partial<Settings>;

/**
 * Switches that react at once. Changes are saved one after the other, so quick
 * taps always end with what the screen shows.
 */
export function useMessageSettings() {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const [changes, setChanges] = useState<Changes>({});
  const waiting = useRef<Changes>({});
  const saving = useRef(false);

  const save = async () => {
    saving.current = true;
    while (Object.keys(waiting.current).length > 0) {
      const sent = waiting.current;
      let problem = "";
      try {
        const res = await api.put("/notifications/settings", sent, {
          silent: true,
        });
        await updateUser(res.data);
      } catch (e: any) {
        problem =
          e?.response?.data?.message ||
          "Your change was not saved. Check your connection and try again.";
      }

      // A switch that was tapped again in the meantime is saved once more.
      const rest = { ...waiting.current };
      let settled = false;
      for (const key of Object.keys(sent) as (keyof Settings)[]) {
        if (rest[key] !== sent[key]) continue;
        delete rest[key];
        settled = true;
      }
      waiting.current = rest;
      setChanges(rest);
      if (problem && settled) showToast(problem, "error");
    }
    saving.current = false;
  };

  const change = (key: keyof Settings, value: boolean) => {
    waiting.current = { ...waiting.current, [key]: value };
    setChanges(waiting.current);
    if (!saving.current) void save();
  };

  return {
    whatsapp: changes.whatsapp ?? user?.whatsappUpdates ?? false,
    haircuts: changes.haircuts ?? user?.haircutReminders ?? true,
    change,
  };
}
