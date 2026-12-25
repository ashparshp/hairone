import React, { useEffect, useRef } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/** Quick at first and soft at the end, the same for everything that comes in. */
export const EASE_OUT = Easing.out(Easing.cubic);

type EnterProps = {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
};

function Enter({
  children,
  delay = 0,
  duration = 260,
  style,
  x = 0,
  y = 0,
}: EnterProps & { x?: number; y?: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: EASE_OUT }),
    );
  }, [delay, duration, progress]);

  const motion = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateX: (1 - progress.value) * x },
      { translateY: (1 - progress.value) * y },
    ],
  }));

  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}

/** Fades in while it moves up a little. */
export const FadeInView = (props: EnterProps) => <Enter {...props} y={10} />;

/** A bar that comes up from the bottom edge. */
export const RiseInView = (props: EnterProps) => <Enter {...props} y={56} />;

/** Comes in from the side the next or the last step is on. */
export const SlideInView = ({
  from,
  ...props
}: EnterProps & { from: "left" | "right" | "none" }) => (
  <Enter {...props} x={{ left: -32, right: 32, none: 0 }[from]} />
);

/** Gives its content a small bounce each time `on` becomes true. */
export function Pop({
  on,
  children,
  style,
}: {
  on: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useSharedValue(1);
  const wasOn = useRef(on);

  useEffect(() => {
    if (on && !wasOn.current) {
      scale.value = withSequence(
        withTiming(0.8, { duration: 70 }),
        withSpring(1, { damping: 11, stiffness: 320, mass: 0.6 }),
      );
    }
    wasOn.current = on;
  }, [on, scale]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}

/** For the one mark that says it worked. */
export function PopIn({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const scale = useSharedValue(0);

  useEffect(() => {
    scale.value = withDelay(
      delay,
      withSpring(1, { damping: 10, stiffness: 220, mass: 0.7 }),
    );
  }, [delay, scale]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={motion}>{children}</Animated.View>;
}
