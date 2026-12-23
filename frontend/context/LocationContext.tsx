import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { Platform } from "react-native";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "./AuthContext";

const LOCATION_CACHE_KEY = "hairone_last_location_v1";
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes
const GPS_TIMEOUT_MS = 4000;

type CachedLocation = {
  location: Location.LocationObject;
  locationName: string;
  savedAt: number;
};

type LocationContextType = {
  location: Location.LocationObject | null;
  locationName: string;
  isLocating: boolean;
  hasAttemptedLocation: boolean;
  permissionGranted: boolean;
  refreshLocation: (force?: boolean) => Promise<void>;
};

const LocationContext = createContext<LocationContextType>({
  location: null,
  locationName: "Locating...",
  isLocating: false,
  hasAttemptedLocation: false,
  permissionGranted: false,
  refreshLocation: async () => {},
});

export const useLocation = () => useContext(LocationContext);

async function readCache(): Promise<CachedLocation | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? localStorage.getItem(LOCATION_CACHE_KEY)
        : await SecureStore.getItemAsync(LOCATION_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedLocation;
  } catch {
    return null;
  }
}

async function writeCache(payload: CachedLocation) {
  try {
    const raw = JSON.stringify(payload);
    if (Platform.OS === "web") {
      localStorage.setItem(LOCATION_CACHE_KEY, raw);
    } else {
      await SecureStore.setItemAsync(LOCATION_CACHE_KEY, raw);
    }
  } catch {
    // ignore
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("location_timeout")), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export const LocationProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { isLoading: authLoading } = useAuth();
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [locationName, setName] = useState("Locating...");
  // A copy for refreshLocation. If that function changed with the name, the
  // start-up effect would run again and ask for permission twice.
  const nameRef = useRef(locationName);
  const setLocationName = useCallback((name: string) => {
    nameRef.current = name;
    setName(name);
  }, []);
  const [isLocating, setIsLocating] = useState(false);
  const [hasAttemptedLocation, setHasAttemptedLocation] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const lastFetchedRef = useRef(0);
  const hasLocationRef = useRef(false);

  const refreshLocation = useCallback(async (force = false) => {
    const now = Date.now();
    if (
      !force &&
      lastFetchedRef.current > 0 &&
      now - lastFetchedRef.current < CACHE_DURATION
    ) {
      setHasAttemptedLocation(true);
      setIsLocating(false);
      return;
    }

    setIsLocating(true);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocationName("Permission Denied");
        setPermissionGranted(false);
        return;
      }
      setPermissionGranted(true);

      // Fast path — last known (usually instant). Soft refresh stops here so we
      // don't log GPS timeouts when location is already usable in the UI.
      let lastKnown: Location.LocationObject | null = null;
      try {
        lastKnown = (await Location.getLastKnownPositionAsync()) || null;
      } catch {
        lastKnown = null;
      }

      if (lastKnown) {
        setLocation(lastKnown);
        hasLocationRef.current = true;
        setHasAttemptedLocation(true);
        lastFetchedRef.current = Date.now();

        if (!force) {
          if (!nameRef.current || nameRef.current === "Locating...") {
            try {
              const address = await withTimeout(
                Location.reverseGeocodeAsync(lastKnown.coords),
                2500,
              );
              if (address[0]) {
                const city =
                  address[0].city || address[0].region || "Unknown City";
                const country = address[0].isoCountryCode || "";
                const name = `${city}, ${country}`;
                setLocationName(name);
                await writeCache({
                  location: lastKnown,
                  locationName: name,
                  savedAt: lastFetchedRef.current,
                });
              }
            } catch {
              // keep existing label
            }
          }
          return;
        }
      }

      // Fresh GPS only when forced (pull-to-refresh) or no last-known fix
      const loc = await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: force
            ? Location.Accuracy.Balanced
            : Location.Accuracy.Low,
        }),
        GPS_TIMEOUT_MS,
      );

      setLocation(loc);
      hasLocationRef.current = true;
      lastFetchedRef.current = Date.now();

      let name = "Current Location";
      try {
        const address = await withTimeout(
          Location.reverseGeocodeAsync(loc.coords),
          2500,
        );
        if (address[0]) {
          const city = address[0].city || address[0].region || "Unknown City";
          const country = address[0].isoCountryCode || "";
          name = `${city}, ${country}`;
        }
      } catch {
        // keep generic name
      }

      setLocationName(name);
      await writeCache({
        location: loc,
        locationName: name,
        savedAt: lastFetchedRef.current,
      });
    } catch (e: any) {
      // If UI already has a fix (cache / last-known), timeout is harmless
      if (hasLocationRef.current) {
        lastFetchedRef.current = Date.now();
        return;
      }
      if (__DEV__ && e?.message !== "location_timeout") {
        console.log("Location unavailable", e?.message || e);
      }
      setLocationName("Location Unavailable");
    } finally {
      setIsLocating(false);
      setHasAttemptedLocation(true);
    }
  }, [setLocationName]);

  // Start only after auth finishes so SecureStore isn't contended during splash
  useEffect(() => {
    if (authLoading) return;

    let mounted = true;

    const boot = async () => {
      const cached = await readCache();
      if (!mounted) return;

      if (cached?.location) {
        setLocation(cached.location);
        setLocationName(cached.locationName || "Current Location");
        lastFetchedRef.current = cached.savedAt || 0;
        hasLocationRef.current = true;
        setHasAttemptedLocation(true);
        setIsLocating(false);

        const age = Date.now() - (cached.savedAt || 0);
        if (age < CACHE_DURATION) {
          return; // fresh enough — skip GPS on launch
        }
      }

      // Defer GPS so home can paint first
      setTimeout(() => {
        if (mounted) void refreshLocation(false);
      }, 300);
    };

    boot();
    return () => {
      mounted = false;
    };
  }, [authLoading, refreshLocation, setLocationName]);

  return (
    <LocationContext.Provider
      value={{
        location,
        locationName,
        isLocating,
        hasAttemptedLocation,
        permissionGranted,
        refreshLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};
