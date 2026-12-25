import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Toast, TOAST_OUT, type ToastType } from "../components/Toast";

interface ToastContextData {
  showToast: (message: string, type?: ToastType) => void;
  hideToast: () => void;
}

type Shown = { id: number; message: string; type: ToastType; leaving: boolean };

const ToastContext = createContext<ToastContextData>({} as ToastContextData);

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toast, setToast] = useState<Shown | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastId = useRef(0);

  // One timer at a time, so an old message never closes a new one.
  const later = useCallback((action: () => void, ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(action, ms);
  }, []);

  const hideToast = useCallback(() => {
    setToast((shown) => shown && { ...shown, leaving: true });
    later(() => setToast(null), TOAST_OUT);
  }, [later]);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      lastId.current += 1;
      setToast({ id: lastId.current, message, type, leaving: false });
      // Long messages need time to read.
      later(hideToast, Math.max(2800, message.length * 65));
    },
    [hideToast, later],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo(
    () => ({ showToast, hideToast }),
    [showToast, hideToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          leaving={toast.leaving}
          onPress={hideToast}
        />
      ) : null}
    </ToastContext.Provider>
  );
};
