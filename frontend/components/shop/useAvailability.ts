import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";

/**
 * The switch of a service or combo. It moves at once and goes back when the
 * server says no. While it is being saved more taps on it do nothing.
 */
export function useAvailability(path: string, onShop: (shop: any) => void) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState<Record<string, boolean | undefined>>({});
  const mark = (item: any, value?: boolean) =>
    setSaving((current) => ({ ...current, [item._id]: value }));

  const isOn = (item: any): boolean =>
    saving[item._id] ?? item.isAvailable !== false;

  const toggle = async (item: any, isAvailable: boolean) => {
    if (saving[item._id] !== undefined) return;
    mark(item, isAvailable);
    try {
      const res = await api.put(`${path}/${item._id}`, { isAvailable });
      onShop(res.data);
    } catch (e) {
      showToast(getErrorMessage(e, "This was not saved. Try again."), "error");
    } finally {
      mark(item);
    }
  };

  return { isOn, toggle };
}
