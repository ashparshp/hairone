import axios, { InternalAxiosRequestConfig } from "axios";
import * as SecureStore from "expo-secure-store";
import { Alert, Platform } from "react-native";

declare module "axios" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  export interface AxiosRequestConfig<D = any, P = any> {
    /** Work in the background: no message when the server does not answer. */
    silent?: boolean;
  }
}

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const DEFAULT_TIMEOUT_MS = 10000;
const PAYMENT_TIMEOUT_MS = 45000;
const UPLOAD_TIMEOUT_MS = 60000;

if (!API_URL) {
  throw new Error(
    "EXPO_PUBLIC_API_URL is not defined. Copy frontend/.env.example to frontend/.env and set your API URL.",
  );
}

const api = axios.create({
  baseURL: API_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    "Content-Type": "application/json",
  },
});

let logoutCallback: (() => void) | null = null;
/** Single-flight gate so parallel 401s don't spam Session Expired alerts. */
let handlingUnauthorized = false;
let timeoutShown = false;
/**
 * Avoid SecureStore on every request — major startup/API latency win.
 * undefined: not read from the phone yet, null: nobody is logged in.
 */
let memoryToken: string | null | undefined;

export const setupAuthInterceptor = (callback: () => void) => {
  logoutCallback = callback;
};

/** Call after a successful login so future 401s can alert again. */
export const resetUnauthorizedGate = () => {
  handlingUnauthorized = false;
};

export const setApiAuthToken = (token: string | null) => {
  memoryToken = token;
};

/** The login in use right now. */
export const getApiAuthToken = () => memoryToken ?? null;

const isPublicAuthUrl = (url = "") =>
  /\/auth\/(send-otp|verify-otp|logout)/i.test(url);

const clearLocalSession = async () => {
  memoryToken = null;
  if (Platform.OS === "web") {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("hairone_session_v1");
  } else {
    await Promise.all([
      SecureStore.deleteItemAsync("token"),
      SecureStore.deleteItemAsync("user"),
      SecureStore.deleteItemAsync("hairone_session_v1"),
    ]);
  }
};

const showSessionExpiredOnce = () => {
  if (Platform.OS === "web") {
    window.alert("Session expired. Please log in again.");
  } else {
    Alert.alert("Session Expired", "Please log in again.");
  }
};

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const url = config.url || "";
    if (config.data instanceof FormData) config.timeout = UPLOAD_TIMEOUT_MS;
    else if (url.includes("/payments/")) config.timeout = PAYMENT_TIMEOUT_MS;
    else config.timeout = DEFAULT_TIMEOUT_MS;

    if (memoryToken === undefined) {
      const stored =
        Platform.OS === "web"
          ? localStorage.getItem("token")
          : await SecureStore.getItemAsync("token");
      // Somebody may have logged in or out while it was being read.
      if (memoryToken === undefined) memoryToken = stored;
    }

    // The logout request brings the login that it ends.
    if (memoryToken && !config.headers.has("Authorization")) {
      config.headers.set("Authorization", `Bearer ${memoryToken}`);
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";

    // A late answer to an earlier login says nothing about the one in use.
    const usedLogin =
      Boolean(memoryToken) &&
      error.config?.headers?.Authorization === `Bearer ${memoryToken}`;

    if (status === 401 && usedLogin && !isPublicAuthUrl(url)) {
      if (!handlingUnauthorized) {
        handlingUnauthorized = true;
        try {
          if (logoutCallback) {
            logoutCallback();
          } else {
            await clearLocalSession();
          }
          showSessionExpiredOnce();
        } catch {
          // Best-effort session clear; still reject below
        }
      }
    }

    // Several requests often time out together; one message is enough. The
    // booking screen explains a slow payment itself.
    if (
      error.code === "ECONNABORTED" &&
      !handlingUnauthorized &&
      !timeoutShown &&
      !error.config?.silent &&
      !url.includes("/payments/")
    ) {
      timeoutShown = true;
      const closed = () => {
        timeoutShown = false;
      };
      Alert.alert(
        "Connection Timeout",
        "The server is taking too long to respond.",
        [{ text: "OK", onPress: closed }],
        { onDismiss: closed },
      );
    }

    return Promise.reject(error);
  },
);

export const createReview = async (data: {
  bookingId: string;
  rating: number;
  comment?: string;
}) => {
  const response = await api.post("/reviews", data);
  return response.data;
};

export const getShopReviews = async (shopId: string, page = 1) => {
  const response = await api.get(`/reviews/shop/${shopId}?page=${page}`);
  return response.data;
};

export default api;
