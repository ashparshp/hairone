import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { User } from '../types';
import api, {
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
import {
  clearSessionCache,
  readSessionCache,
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
  dismissOnboarding: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [onboardingCheckDone, setOnboardingCheckDone] = useState(false);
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
      await writeSessionCache({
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
          if (!res.data) return;
          setUser(res.data);
          await persistSession(activeToken, res.data, onboardingSkipped, true);
        })
        .catch(async (err) => {
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            await clearSession();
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
  }, [user?._id, user?.id]);

  const dismissOnboarding = React.useCallback(async () => {
    const userId = getUserId(user);
    if (!userId) return;

    setOnboardingDismissed(true);
    try {
      await setOnboardingSkipped(userId);
      if (token && user) {
        const existing = await readSessionCache();
        await writeSessionCache({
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

  const needsOnboarding = needsProfileOnboarding(user, onboardingDismissed);

  // 2. Protect Routes
  useEffect(() => {
    if (isLoading || (user && !onboardingCheckDone)) return;

    const inAuthGroup = segments[0] === '(auth)';
    const onOnboarding = inAuthGroup && String(segments[1]) === 'onboarding';

    // If NOT logged in and trying to access app -> Go to Login
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
      return;
    }

    if (!user) return;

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
  }, [user, isLoading, onboardingCheckDone, needsOnboarding, segments, router]);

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
    await writeSessionCache({
      token: newToken,
      user: newUser,
      onboardingSkipped: skipped,
      refreshedAt: Date.now(),
    });
  }, []);

  // 4. Logout — clear session first so we don't sit on a blank transition
  const logout = React.useCallback(() => {
    setApiAuthToken(null);
    setToken(null);
    setUser(null);

    // Navigate immediately; avoid waiting on network/storage
    try {
      router.replace('/(auth)/login');
    } catch (e) {
      console.log('Logout navigation failed', e);
    }

    // Best-effort cleanup in the background
    void (async () => {
      try {
        await api.post('/auth/logout');
      } catch (e) {
        console.log('Server logout failed; clearing local session anyway', e);
      }

      try {
        await clearSessionCache();
      } catch (e) {
        console.log('Failed to clear local session storage', e);
      }
    })();
  }, [router]);

  // Register the logout function with the API interceptor
  useEffect(() => {
    setupAuthInterceptor(logout);
  }, [logout]);

  const refreshUser = React.useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data && token) {
        setUser(res.data);
        await writeSessionCache({
          token,
          user: res.data,
          onboardingSkipped: onboardingDismissed,
        });
      }
    } catch (e) {
      console.log('Failed to refresh user', e);
    }
  }, [token, onboardingDismissed]);

  const value = React.useMemo(() => ({
    user,
    token,
    isLoading,
    onboardingReady: onboardingCheckDone,
    needsOnboarding,
    login,
    logout,
    refreshUser,
    dismissOnboarding,
  }), [user, token, isLoading, onboardingCheckDone, needsOnboarding, login, logout, refreshUser, dismissOnboarding]);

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