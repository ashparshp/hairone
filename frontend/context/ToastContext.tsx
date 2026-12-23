import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react-native";
import { useTheme } from "./ThemeContext";
import { Spacing } from "../constants/Spacing";

type ToastType = "success" | "error" | "info";

interface ToastContextData {
  showToast: (message: string, type?: ToastType) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextData>({} as ToastContextData);

export const useToast = () => useContext(ToastContext);

const TITLES: Record<ToastType, string> = {
  success: "Success",
  error: "Something went wrong",
  info: "Info",
};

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
        : colors.statusInfo;

  const softBg =
    type === "success"
      ? colors.statusSuccessSoft
      : type === "error"
        ? colors.statusDangerSoft
        : "rgba(59, 130, 246, 0.14)";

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
            accessibilityLabel="Dismiss notification"
            style={({ pressed }) => [
              styles.toast,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.96 : 1,
                ...Platform.select({
                  ios: {
                    shadowColor: colors.shadow,
                    shadowOffset: { width: 0, height: 8 },
                    shadowOpacity: 0.14,
                    shadowRadius: 16,
                  },
                  android: { elevation: 10 },
                }),
              },
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: softBg }]}>
              <Icon size={18} color={accent} strokeWidth={2.4} />
            </View>

            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.text }]}>
                {TITLES[type]}
              </Text>
              <Text
                style={[styles.message, { color: colors.textMuted }]}
                numberOfLines={3}
              >
                {message}
              </Text>
            </View>

            <View style={[styles.dismiss, { backgroundColor: colors.surfaceSoft }]}>
              <X size={14} color={colors.textMuted} strokeWidth={2.5} />
            </View>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 9999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  dismiss: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
