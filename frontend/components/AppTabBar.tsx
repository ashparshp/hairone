import React, { useEffect } from "react";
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
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useTheme } from "../context/ThemeContext";
import { Spacing } from "../constants/Spacing";

const INDICATOR_WIDTH = 22;
const BAR_PAD_H = 4;
const SPRING = { damping: 16, stiffness: 220, mass: 0.7 };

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

  useEffect(() => {
    progress.value = withSpring(isActive ? 1 : 0, SPRING);
  }, [isActive, progress]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + progress.value * 0.1 }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1],
      [inactiveColor, activeColor],
    ),
    opacity: 0.75 + progress.value * 0.25,
  }));

  const Icon = item.icon;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.75 }]}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: isActive }}
    >
      <Animated.View style={iconStyle}>
        <Icon
          size={22}
          color={isActive ? activeColor : inactiveColor}
          strokeWidth={isActive ? 2.4 : 2}
        />
      </Animated.View>
      <Animated.Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[
          styles.label,
          { fontWeight: isActive ? "700" : "500" },
          labelStyle,
        ]}
      >
        {item.label}
      </Animated.Text>
      {/* Spacer so layout matches indicator track */}
      <View style={styles.indicatorSpacer} />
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
  const indicatorIndex = useSharedValue(activeTabIndex);

  useEffect(() => {
    indicatorIndex.value = withSpring(activeTabIndex, SPRING);
  }, [activeTabIndex, indicatorIndex]);

  const indicatorStyle = useAnimatedStyle(() => {
    const inner = Math.max(barWidth.value - BAR_PAD_H * 2, 0);
    const tabW = tabs.length > 0 ? inner / tabs.length : 0;
    const x =
      BAR_PAD_H +
      indicatorIndex.value * tabW +
      (tabW - INDICATOR_WIDTH) / 2;

    return {
      transform: [{ translateX: x }],
      opacity: barWidth.value > 0 ? 1 : 0,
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
    gap: 4,
    minHeight: 48,
    zIndex: 1,
  },
  label: {
    fontSize: 10,
    letterSpacing: 0.1,
    textAlign: "center",
    width: "100%",
  },
  indicatorSpacer: {
    width: INDICATOR_WIDTH,
    height: 3,
    marginTop: 2,
  },
  indicator: {
    position: "absolute",
    bottom: 8,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 3,
    borderRadius: 999,
  },
});
