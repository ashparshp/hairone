import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../context/ThemeContext";
import { Spacing } from "../constants/Spacing";
import { tick } from "../utils/haptics";
import { Pop } from "./AnimatedViews";
import { justPressed } from "./ui/Kit";

const INDICATOR_WIDTH = 24;
const INDICATOR_HEIGHT = 3;
const BAR_PAD_H = 4;
const FADE = 28;

const SNAP = {
  duration: 160,
  easing: Easing.out(Easing.quad),
};

export type AppTabItem = {
  id: string;
  label: string;
  icon: React.ComponentType<{
    size?: number;
    color?: string;
    strokeWidth?: number;
  }>;
  routeName: string;
  /** Small count over the icon; hidden when zero. */
  badge?: number;
};

type AppTabBarProps = {
  state: any;
  navigation: any;
  tabs: AppTabItem[];
  style?: StyleProp<ViewStyle>;
};

export function AppTabBar({ state, navigation, tabs, style }: AppTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  const routeName = state.routes[state.index]?.name as string | undefined;
  const [selectedRoute, setSelectedRoute] = useState(routeName);
  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((t) => t.routeName === (selectedRoute ?? routeName)),
  );

  const barWidth = useSharedValue(0);
  const fromIndex = useSharedValue(activeTabIndex);
  const toIndex = useSharedValue(activeTabIndex);
  const moveProgress = useSharedValue(1);

  const runIndicatorTo = (next: number) => {
    const visual =
      fromIndex.value +
      (toIndex.value - fromIndex.value) * moveProgress.value;
    fromIndex.value = visual;
    toIndex.value = next;
    moveProgress.value = 0;
    moveProgress.value = withTiming(1, SNAP);
  };

  useEffect(() => {
    if (!routeName || routeName === selectedRoute) return;
    setSelectedRoute(routeName);
    const idx = tabs.findIndex((t) => t.routeName === routeName);
    if (idx >= 0) runIndicatorTo(idx);
  }, [routeName]);

  const indicatorStyle = useAnimatedStyle(() => {
    const inner = Math.max(barWidth.value - BAR_PAD_H * 2, 0);
    const tabW = tabs.length > 0 ? inner / tabs.length : 0;
    const p = moveProgress.value;

    const centerOf = (index: number) => BAR_PAD_H + index * tabW + tabW / 2;
    const center =
      centerOf(fromIndex.value) +
      (centerOf(toIndex.value) - centerOf(fromIndex.value)) * p;

    return {
      width: INDICATOR_WIDTH,
      opacity: barWidth.value > 0 ? 1 : 0,
      transform: [{ translateX: center - INDICATOR_WIDTH / 2 }],
    };
  });

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: bottomPad }, style]}
    >
      {/* The list fades out before it reaches the bar. */}
      <LinearGradient
        pointerEvents="none"
        colors={[`${colors.background}00`, colors.background]}
        locations={[0, 0.6]}
        style={[styles.under, { height: bottomPad + 62 + FADE }]}
      />
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            ...Platform.select({
              ios: {
                shadowColor: colors.shadow,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.06,
                shadowRadius: 12,
              },
              android: { elevation: 3 },
            }),
          },
        ]}
        onLayout={(e) => {
          barWidth.value = e.nativeEvent.layout.width;
        }}
      >
        {tabs.map((item, index) => {
          const isActive = item.routeName === selectedRoute;
          const Icon = item.icon;
          const color = isActive ? colors.text : colors.textMuted;

          const onPress = () => {
            if (justPressed()) return;

            // Update UI immediately — don't wait for screen change
            if (!isActive) {
              setSelectedRoute(item.routeName);
              runIndicatorTo(index);
            }

            const target = state.routes.find(
              (r: any) => r.name === item.routeName,
            );
            const event = navigation.emit({
              type: "tabPress",
              target: target?.key,
              canPreventDefault: true,
            });

            // The open tab only hears the press, and its list goes to the top.
            if (!isActive && !event.defaultPrevented) {
              tick();
              navigation.navigate(item.routeName);
            }
          };

          return (
            <Pressable
              key={item.id}
              onPress={onPress}
              style={({ pressed }) => [
                styles.tab,
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="tab"
              accessibilityLabel={
                item.badge ? `${item.label}, ${item.badge} waiting` : item.label
              }
              accessibilityState={{ selected: isActive }}
            >
              <Pop on={isActive}>
                <Icon
                  size={22}
                  color={color}
                  strokeWidth={isActive ? 2.35 : 2}
                />
                {item.badge ? (
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: colors.text,
                        borderColor: colors.card,
                      },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: colors.card }]}>
                      {item.badge > 9 ? "9+" : item.badge}
                    </Text>
                  </View>
                ) : null}
              </Pop>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={[
                  styles.label,
                  {
                    color,
                    fontWeight: isActive ? "700" : "500",
                  },
                ]}
              >
                {item.label}
              </Text>
              <View style={styles.indicatorSpacer} />
            </Pressable>
          );
        })}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            { backgroundColor: colors.tint },
            indicatorStyle,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.lg,
    zIndex: 50,
  },
  under: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: BAR_PAD_H,
    paddingTop: 10,
    paddingBottom: 8,
    minHeight: 62,
    overflow: "hidden",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minHeight: 48,
    zIndex: 1,
  },
  badge: {
    position: "absolute",
    top: -7,
    left: 14,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 12, lineHeight: 15, fontWeight: "700" },
  label: {
    fontSize: 12,
    textAlign: "center",
    width: "100%",
  },
  indicatorSpacer: {
    width: INDICATOR_WIDTH,
    height: INDICATOR_HEIGHT,
    marginTop: 2,
  },
  indicator: {
    position: "absolute",
    bottom: 8,
    left: 0,
    height: INDICATOR_HEIGHT,
    borderRadius: 999,
  },
});
