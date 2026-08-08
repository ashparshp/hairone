import React, { useEffect } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { Spacing } from "../constants/Spacing";

const INDICATOR_WIDTH = 24;
const INDICATOR_HEIGHT = 3;
const BAR_PAD_H = 4;

/** Smooth, non-bouncy easing — feels more intentional than spring */
const MOVE = {
  duration: 340,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
};

const FADE = {
  duration: 220,
  easing: Easing.out(Easing.cubic),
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
};

type AppTabBarProps = {
  state: any;
  navigation: any;
  tabs: AppTabItem[];
  style?: StyleProp<ViewStyle>;
};

function TabButton({
  item,
  isActive,
  activeColor,
  inactiveColor,
  onPress,
}: {
  item: AppTabItem;
  isActive: boolean;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
}) {
  const progress = useSharedValue(isActive ? 1 : 0);
  const pressed = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(isActive ? 1 : 0, FADE);
  }, [isActive, progress]);

  const contentStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      transform: [
        { translateY: interpolate(p, [0, 1], [1.5, 0]) },
        {
          scale: interpolate(p, [0, 1], [0.96, 1]) * (1 - pressed.value * 0.06),
        },
      ],
    };
  });

  const activeLayer = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const inactiveLayer = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
  }));

  const labelActive = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const labelInactive = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
  }));

  const Icon = item.icon;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        pressed.value = withTiming(1, { duration: 90 });
      }}
      onPressOut={() => {
        pressed.value = withTiming(0, { duration: 160 });
      }}
      style={styles.tab}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: isActive }}
    >
      <Animated.View style={[styles.tabContent, contentStyle]}>
        <View style={styles.iconStack}>
          <Animated.View style={[styles.iconLayer, inactiveLayer]}>
            <Icon size={22} color={inactiveColor} strokeWidth={2} />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, activeLayer]}>
            <Icon size={22} color={activeColor} strokeWidth={2.35} />
          </Animated.View>
        </View>

        <View style={styles.labelStack}>
          <Animated.Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.label, styles.labelBase, { color: inactiveColor }, labelInactive]}
          >
            {item.label}
          </Animated.Text>
          <Animated.Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.label,
              styles.labelBase,
              styles.labelActive,
              { color: activeColor },
              labelActive,
            ]}
          >
            {item.label}
          </Animated.Text>
        </View>

        <View style={styles.indicatorSpacer} />
      </Animated.View>
    </Pressable>
  );
}

export function AppTabBar({ state, navigation, tabs, style }: AppTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  const activeRoute = state.routes[state.index]?.name;
  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((t) => t.routeName === activeRoute),
  );

  const barWidth = useSharedValue(0);
  const fromIndex = useSharedValue(activeTabIndex);
  const toIndex = useSharedValue(activeTabIndex);
  const moveProgress = useSharedValue(1);

  useEffect(() => {
    const visual =
      fromIndex.value +
      (toIndex.value - fromIndex.value) * moveProgress.value;
    fromIndex.value = visual;
    toIndex.value = activeTabIndex;
    moveProgress.value = 0;
    moveProgress.value = withTiming(1, MOVE);
  }, [activeTabIndex, fromIndex, moveProgress, toIndex]);

  const indicatorStyle = useAnimatedStyle(() => {
    const inner = Math.max(barWidth.value - BAR_PAD_H * 2, 0);
    const tabW = tabs.length > 0 ? inner / tabs.length : 0;
    const p = moveProgress.value;

    const centerOf = (index: number) =>
      BAR_PAD_H + index * tabW + tabW / 2;

    const fromC = centerOf(fromIndex.value);
    const toC = centerOf(toIndex.value);
    const center = fromC + (toC - fromC) * p;

    const distance = Math.abs(toIndex.value - fromIndex.value);
    const stretch = interpolate(
      p,
      [0, 0.4, 1],
      [1, 1 + Math.min(distance, 2.5) * 0.65, 1],
      Extrapolation.CLAMP,
    );
    const width = INDICATOR_WIDTH * stretch;

    return {
      width,
      opacity: barWidth.value > 0 ? 1 : 0,
      transform: [{ translateX: center - width / 2 }],
    };
  });

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: bottomPad }, style]}
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            ...Platform.select({
              ios: {
                shadowColor: colors.shadow,
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.12,
                shadowRadius: 20,
              },
              android: { elevation: 12 },
            }),
          },
        ]}
        onLayout={(e) => {
          barWidth.value = e.nativeEvent.layout.width;
        }}
      >
        {tabs.map((item) => {
          const isActive = item.routeName === activeRoute;

          const onPress = () => {
            const target = state.routes.find(
              (r: any) => r.name === item.routeName,
            );
            const event = navigation.emit({
              type: "tabPress",
              target: target?.key,
              canPreventDefault: true,
            });

            if (!isActive && !event.defaultPrevented) {
              if (Platform.OS !== "web") {
                Haptics.selectionAsync().catch(() => {});
              }
              navigation.navigate(item.routeName);
            }
          };

          return (
            <TabButton
              key={item.id}
              item={item}
              isActive={isActive}
              activeColor={colors.tint}
              inactiveColor={colors.iconInactive}
              onPress={onPress}
            />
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
    minHeight: 48,
    zIndex: 1,
  },
  tabContent: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    width: "100%",
  },
  iconStack: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  iconLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  labelStack: {
    height: 13,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  labelBase: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  label: {
    fontSize: 10,
    letterSpacing: 0.1,
    textAlign: "center",
    fontWeight: "500",
  },
  labelActive: {
    fontWeight: "700",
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
