import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { ListSkeleton } from "./ui/Kit";
import { PhotoGrid } from "./booking/PhotoGrid";

type ShopDetailTabSkeletonProps = {
  variant?: "services" | "combos" | "reviews" | "gallery";
};

/** Stands in for a tab of the salon page while it loads. */
export function ShopDetailTabSkeleton({
  variant = "services",
}: ShopDetailTabSkeletonProps) {
  if (variant !== "gallery") return <ListSkeleton rows={4} />;
  return (
    <View accessibilityLabel="Loading">
      <PhotoGrid>
        {[0, 1, 2, 3].map((item) => (
          <PulsingPhoto key={item} />
        ))}
      </PhotoGrid>
    </View>
  );
}

function PulsingPhoto() {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[styles.photo, { backgroundColor: colors.surfaceStrong, opacity }]}
    />
  );
}

const styles = StyleSheet.create({ photo: { flex: 1 } });
