import React from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";

type LoginHeroProps = {
  children: React.ReactNode;
  sheetColor: string;
};

const SCREEN_H = Dimensions.get("window").height;

export default function LoginHero({ children, sheetColor }: LoginHeroProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const heroHeight = Math.max(300, Math.round(SCREEN_H * 0.42));
  const isDark = theme === "dark";

  const gradient = (
    isDark
      ? ["#3F3F46", "#52525B", "#27272A"]
      : ["#9CA3AF", "#6B7280", "#52525B"]
  ) as [string, string, ...string[]];

  return (
    <View style={[styles.wrap, { height: heroHeight + 40, backgroundColor: sheetColor }]}>
      {/* Extend past the wave start so no hairline seam shows */}
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.hero,
          { height: heroHeight + 4, paddingTop: insets.top },
        ]}
      >
        <View style={styles.heroContent}>{children}</View>
      </LinearGradient>

      <Svg
        width="100%"
        height={88}
        viewBox="0 0 390 88"
        preserveAspectRatio="none"
        style={[styles.wave, { top: heroHeight - 56 }]}
      >
        <Path
          d="M0 52 C 80 52 110 18 195 18 C 280 18 310 52 390 52 L390 88 L0 88 Z"
          fill={sheetColor}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    position: "relative",
    overflow: "hidden",
  },
  hero: {
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  heroContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 36,
    zIndex: 1,
  },
  wave: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 2,
  },
});
