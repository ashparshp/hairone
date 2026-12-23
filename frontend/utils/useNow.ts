import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

/** The current time. It moves on while the screen is in front. */
export const useNow = (): number => {
  const [now, setNow] = useState(() => Date.now());

  useFocusEffect(
    useCallback(() => {
      const tick = () => setNow(Date.now());
      tick();
      const timer = setInterval(tick, 30000);
      return () => clearInterval(timer);
    }, []),
  );

  return now;
};
