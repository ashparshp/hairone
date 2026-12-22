import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import api from "../../services/api";
import {
  getSettlementStage,
  needsReply,
  type Settlement,
} from "../../utils/adminDisplay";

export type AdminList<T> = {
  data: T;
  /** First load only; later loads keep the old rows on screen. */
  loading: boolean;
  refreshing: boolean;
  /** Nothing could be loaded at all. */
  failed: boolean;
  /** The rows on screen are from an earlier load. */
  stale: boolean;
  load: () => Promise<void>;
  refresh: () => Promise<void>;
};

export function useAdminFetch<T>(url: string, initial: T): AdminList<T> {
  const [data, setData] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const hasData = useRef(false);

  const load = useCallback(async () => {
    const request = ++latest.current;
    if (!hasData.current) setFailed(false);
    try {
      const res = await api.get(url);
      if (request !== latest.current) return;
      hasData.current = true;
      setData(res.data);
      setLoaded(true);
      setFailed(false);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [url]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return useMemo(
    () => ({
      data,
      loading: !loaded && !failed,
      refreshing,
      failed: failed && !loaded,
      stale: failed && loaded,
      load,
      refresh,
    }),
    [data, loaded, failed, refreshing, load, refresh],
  );
}

/** Loads when the screen opens and again each time it is returned to. */
export function useLoadOnFocus(...loads: (() => Promise<void>)[]) {
  useFocusEffect(
    useCallback(() => {
      loads.forEach((load) => load());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, loads),
  );
}

/** Selected segment that returns to the first one when opened from Home. */
export function useQueueTab<K extends string>(first: K) {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [tab, setTab] = useState<K>(first);
  useEffect(() => {
    if (focus) setTab(first);
  }, [focus, first]);
  return [tab, setTab] as const;
}

type AdminDataContext = {
  requests: AdminList<any[]>;
  tickets: AdminList<any[]>;
  settlements: AdminList<Settlement[]>;
  counts: { requests: number; money: number; support: number };
};

const Context = createContext<AdminDataContext>({} as AdminDataContext);

export const useAdminData = () => useContext(Context);

/** The queues that need work, shared so the tab badges always match the lists. */
export function AdminDataProvider({ children }: { children: React.ReactNode }) {
  const requests = useAdminFetch<any[]>("/admin/applications", []);
  const tickets = useAdminFetch<any[]>("/support/all", []);
  const settlements = useAdminFetch<Settlement[]>("/finance/settlements", []);

  const value = useMemo(
    () => ({
      requests,
      tickets,
      settlements,
      counts: {
        requests: requests.data.length,
        support: tickets.data.filter(needsReply).length,
        money: settlements.data.filter((s) =>
          ["confirm", "pay"].includes(getSettlementStage(s)),
        ).length,
      },
    }),
    [requests, tickets, settlements],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
