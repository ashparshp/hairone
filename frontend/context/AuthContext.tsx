import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { User } from '../types';
import api, {
  getApiAuthToken,
  setupAuthInterceptor,
  resetUnauthorizedGate,
  setApiAuthToken,
} from '../services/api';
import {
  getOnboardingSkipped,
  getUserId,
  needsProfileOnboarding,
  setOnboardingSkipped,
} from '../utils/onboarding';
import { getServerFeatures } from '../services/features';
import { forgetGoogle } from '../services/google';
import { readFlag, removeFlag, writeFlag } from '../utils/phoneFlags';
import {
  clearSessionCache,
  readSessionCache,
  SessionCache,
  shouldRefreshSession,
  writeSessionCache,
} from '../utils/sessionCache';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  onboardingReady: boolean;
  needsOnboarding: boolean;
  login: (token: string, userData: any) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  /** For replies that already carry the changed profile. */
  updateUser: (profile: User) => Promise<void>;
  dismissOnboarding: () => Promise<void>;
  /** After the number is added, someone new also gets to see their profile. */
  phoneAdded: (profile: User) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/** Keeps the session on the phone, unless that login has ended meanwhile. */
const saveSession = async (session: SessionCache) => {
  if (getApiAuthToken() === session.token) await writeSessionCache(session);
};

/** The login that the server still has to end, kept until it has. */
const ENDING_KEY = 'hairone_ending_login_v1';

/**
 * With the login the server also forgets this phone, so that no messages for
 * the old account arrive. Answers whether there is nothing left to do.
 */
async function finishLogout(): Promise<boolean> {
  const token = await readFlag(ENDING_KEY);
  if (!token) return true;
  // The older server ends every login of the account, so not after a new one.
  if (getApiAuthToken() && !(await getServerFeatures()).notifications) {
    return false;
  }
  try {
    await api.post('/auth/logout', undefined, {
      headers: { Authorization: `Bearer ${token}` },
      silent: true,
    });
  } catch (e: any) {
    if (!e?.response || e.response.status >= 500) return false;
  }
  if ((await readFlag(ENDING_KEY)) === token) await removeFlag(ENDING_KEY);
  return true;
}

/** After a bad connection it is tried again, also at the next start. */
async function endLogin(token: string) {
  await writeFlag(ENDING_KEY, token);
  for (const seconds of [0, 5, 30, 120]) {
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    if (await finishLogout()) return;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [onboardingCheckDone, setOnboardingCheckDone] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  // 1. One SecureStore read for session → hide splash ASAP. Refresh /me in background.
  useEffect(() => {
    const clearSession = async () => {
      setApiAuthToken(null);
      await clearSessionCache();
      setToken(null);
      setUser(null);
    };

    const persistSession = async (
      nextToken: string,
      nextUser: any,
      onboardingSkipped?: boolean,
      markRefreshed = false,
      previousRefreshedAt?: number,
    ) => {
      await saveSession({
        token: nextToken,
        user: nextUser,
        onboardingSkipped,
        refreshedAt: markRefreshed
          ? Date.now()
          : previousRefreshedAt,
      });
    };

    const refreshMeInBackground = (
      activeToken: string,
      onboardingSkipped?: boolean,
    ) => {
      void api
        .get('/auth/me', { timeout: 4000 })
        .then(async (res) => {
          // Logged out, or in as somebody else, while the answer was on its way.
          if (!res.data || getApiAuthToken() !== activeToken) return;
          setUser(res.data);
          await persistSession(activeToken, res.data, onboardingSkipped, true);
        })
        .catch(async (err) => {
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            if (getApiAuthToken() === activeToken) await clearSession();
          } else if (status === 429) {
            // Rate limited — keep cache; try again after TTL
            if (__DEV__) {
              console.log('Background /auth/me rate-limited; using cache');
            }
          } else if (__DEV__) {
            console.log(
              'Background /auth/me failed; keeping cached session',
              err?.message,
            );
          }
        });
    };

    const loadUser = async () => {
      try {
        // Fast path: single session blob
        const session = await readSessionCache();
        if (session) {
          setApiAuthToken(session.token);
          setToken(session.token);
          setUser(session.user);
          setOnboardingDismissed(Boolean(session.onboardingSkipped));
          setOnboardingCheckDone(true);
          setIsLoading(false);
          if (shouldRefreshSession(session)) {
            refreshMeInBackground(session.token, session.onboardingSkipped);
          }
          return;
        }

        // Legacy migration: token + user as separate keys (parallel)
        let storedToken: string | null = null;
        let storedUser: string | null = null;
        if (Platform.OS === 'web') {
          storedToken = localStorage.getItem('token');
          storedUser = localStorage.getItem('user');
        } else {
          [storedToken, storedUser] = await Promise.all([
            SecureStore.getItemAsync('token'),
            SecureStore.getItemAsync('user'),
          ]);
        }

        if (storedToken && storedUser) {
          try {
            const parsed = JSON.parse(storedUser);
            const userId = getUserId(parsed);
            const skipped = userId
              ? await getOnboardingSkipped(userId)
              : false;

            setApiAuthToken(storedToken);
            setToken(storedToken);
            setUser(parsed);
            setOnboardingDismissed(skipped);
            setOnboardingCheckDone(true);
            setIsLoading(false);

            void persistSession(storedToken, parsed, skipped, false);
            refreshMeInBackground(storedToken, skipped);
            return;
          } catch {
            // fall through
          }
        }

        if (storedToken) {
          // No cached user — short network fetch only in this rare case
          setApiAuthToken(storedToken);
          setToken(storedToken);
          try {
            const res = await api.get('/auth/me', { timeout: 3500 });
            const userId = getUserId(res.data);
            const skipped = userId
              ? await getOnboardingSkipped(userId)
              : false;
            setUser(res.data);
            setOnboardingDismissed(skipped);
            await persistSession(storedToken, res.data, skipped, true);
          } catch {
            await clearSession();
          }
          setOnboardingCheckDone(true);
          setIsLoading(false);
          return;
        }

        setOnboardingCheckDone(true);
      } catch (e) {
        console.error('Failed to load user session', e);
        setOnboardingCheckDone(true);
      } finally {
        setIsLoading(false);
      }
    };

    loadUser();
  }, []);

  useEffect(() => {
    const userId = getUserId(user);
    if (!userId) {
      setOnboardingDismissed(false);
      setOnboardingCheckDone(true);
      return;
    }

    let mounted = true;
    // Do not flip onboardingCheckDone to false here — that re-blocked navigation
    // after the fast cache hydrate and felt like a second splash.
    getOnboardingSkipped(userId).then((skipped) => {
      if (mounted) {
        setOnboardingDismissed((current) => current || skipped);
        setOnboardingCheckDone(true);
      }
    });

    return () => {
      mounted = false;
    };
  }, [user?._id]);

  const dismissOnboarding = React.useCallback(async () => {
    const userId = getUserId(user);
    if (!userId) return;

    setOnboardingDismissed(true);
    setShowProfile(false);
    try {
      await setOnboardingSkipped(userId);
      if (token && user) {
        const existing = await readSessionCache();
        await saveSession({
          token,
          user,
          onboardingSkipped: true,
          refreshedAt: existing?.refreshedAt,
        });
      }
    } catch (e) {
      console.log('Failed to persist onboarding skip', e);
    }
  }, [user, token]);

  // The server lets nobody do anything else without a phone number.
  const needsPhone = Boolean(user && !user.phone);
  const needsOnboarding =
    needsProfileOnboarding(user, onboardingDismissed) ||
    Boolean(user && showProfile);

  // 2. Protect Routes
  useEffect(() => {
    if (isLoading || (user && !onboardingCheckDone)) return;

    const inAuthGroup = segments[0] === '(auth)';
    const onOnboarding = inAuthGroup && (segments as string[])[1] === 'onboarding';

    // If NOT logged in and trying to access app -> Go to Login
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
      return;
    }

    if (!user) return;

    if (needsPhone) {
      if (!inAuthGroup || (segments as string[])[1] !== 'phone') {
        router.replace('/(auth)/phone' as any);
      }
      return;
    }

    // Incomplete profile -> stay on / send to onboarding.
    // Must return here so we don't immediately bounce back to home.
    if (needsOnboarding) {
      if (!onOnboarding) {
        router.replace('/(auth)/onboarding' as any);
      }
      return;
    }

    // Logged in + onboarding done, but still in auth stack -> enter app
    if (inAuthGroup) {
      if (user.role === 'admin') {
        router.replace('/admin/(tabs)' as any);
      } else if (user.role === 'owner') {
        router.replace('/(tabs)/dashboard');
      } else {
        router.replace('/(tabs)/home');
      }
    }
  }, [user, isLoading, onboardingCheckDone, needsPhone, needsOnboarding, segments, router]);

  // 3. Login Function (Saves to Storage)
  const login = React.useCallback(async (newToken: string, newUser: any) => {
    resetUnauthorizedGate();
    setApiAuthToken(newToken);
    setToken(newToken);
    setUser(newUser);
    setOnboardingCheckDone(true);

    const userId = getUserId(newUser);
    const skipped = userId ? await getOnboardingSkipped(userId) : false;
    setOnboardingDismissed(skipped);
    await saveSession({
      token: newToken,
      user: newUser,
      onboardingSkipped: skipped,
      refreshedAt: Date.now(),
    });
  }, []);

  // 4. Logout — clear session first so we don't sit on a blank transition
  const logout = React.useCallback(() => {
    const oldToken = getApiAuthToken();
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    setShowProfile(false);
    void forgetGoogle();

    // Without a user the routes below lead to the login page, once.

    // The phone is clean at once; the server may take its time.
    clearSessionCache().catch((e) =>
      console.log('Failed to clear local session storage', e),
    );
    if (oldToken) void endLogin(oldToken);
  }, []);

  // Register the logout function with the API interceptor
  useEffect(() => {
    setupAuthInterceptor(logout);
  }, [logout]);

  // A logout that never reached the server is finished as soon as possible.
  useEffect(() => {
    if (isLoading) return;
    void finishLogout();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void finishLogout();
    });
    return () => subscription.remove();
  }, [isLoading]);

  const updateUser = React.useCallback(async (profile: User) => {
    // The person may have logged out while this was on its way.
    if (!profile || !token || getApiAuthToken() !== token) return;
    setUser(profile);
    await saveSession({
      token,
      user: profile,
      onboardingSkipped: onboardingDismissed,
    });
  }, [token, onboardingDismissed]);

  const phoneAdded = React.useCallback(async (profile: User) => {
    setShowProfile(profile.role === 'user');
    await updateUser(profile);
  }, [updateUser]);

  const refreshUser = React.useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      await updateUser(res.data);
    } catch (e) {
      console.log('Failed to refresh user', e);
    }
  }, [updateUser]);

  const value = React.useMemo(() => ({
    user,
    token,
    isLoading,
    onboardingReady: onboardingCheckDone,
    needsOnboarding,
    login,
    logout,
    refreshUser,
    updateUser,
    dismissOnboarding,
    phoneAdded,
  }), [user, token, isLoading, onboardingCheckDone, needsOnboarding, login, logout, refreshUser, updateUser, dismissOnboarding, phoneAdded]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};