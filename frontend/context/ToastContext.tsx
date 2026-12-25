import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react-native";
import { useTheme } from "./ThemeContext";

type ToastType = "success" | "error" | "info";

interface ToastContextData {
  showToast: (message: string, type?: ToastType) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextData>({} as ToastContextData);

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");
  const [type, setType] = useState<ToastType>("success");

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-16)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: -12,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setVisible(false); // a new message may have come in between
    });
  }, [opacity, translateY]);

  const showToast = useCallback(
    (msg: string, t: ToastType = "success") => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      setMessage(msg);
      setType(t);
      setVisible(true);
      opacity.setValue(0);
      translateY.setValue(-16);

      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 80,
          useNativeDriver: true,
        }),
      ]).start();

      timeoutRef.current = setTimeout(() => {
        hideToast();
      }, Math.max(2800, msg.length * 65)); // long messages need time to read
    },
    [hideToast, opacity, translateY],
  );

  const accent =
    type === "success"
      ? colors.statusSuccess
      : type === "error"
        ? colors.statusDanger
        : colors.textMuted;

  const Icon =
    type === "success"
      ? CheckCircle2
      : type === "error"
        ? AlertCircle
        : Info;

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {visible ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.wrap,
            {
              top: insets.top + 8,
              opacity,
              transform: [{ translateY }],
            },
          ]}
        >
          <Pressable
            onPress={hideToast}
            accessibilityRole="button"
            accessibilityLabel={message}
            accessibilityHint="Tap to close"
            accessibilityLiveRegion="polite"
            style={({ pressed }) => [
              styles.toast,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.96 : 1,
                ...Platform.select({
                  ios: {
                    shadowColor: colors.shadow,
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.08,
                    shadowRadius: 12,
                  },
                  android: { elevation: 4 },
                }),
              },
            ]}
          >
            <Icon size={20} color={accent} />
            <Text
              style={[styles.message, { color: colors.text }]}
              numberOfLines={5}
            >
              {message}
            </Text>
            <X size={18} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 20,
    right: 20,
    zIndex: 9999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  message: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "500" },
});
