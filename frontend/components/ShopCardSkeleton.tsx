import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export const ShopCardSkeleton = () => {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const bone = (style: StyleProp<ViewStyle>) => (
    <Animated.View style={[{ backgroundColor: colors.surfaceStrong, opacity }, style]} />
  );

  return (
    <View
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      accessibilityLabel="Loading"
    >
      {bone(styles.image)}
      <View style={styles.content}>
        {bone(styles.name)}
        {bone(styles.address)}
        {bone(styles.facts)}
      </View>
      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <View style={styles.slot}>
          {bone(styles.slotLabel)}
          {bone(styles.slotValue)}
        </View>
        {bone(styles.book)}
      </View>
    </View>
  );
};

// Same measures as ShopCard, so nothing jumps when the salons arrive.
const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    marginHorizontal: 20,
    marginBottom: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  image: { height: 168 },
  content: { paddingHorizontal: 16, paddingTop: 21, paddingBottom: 18 },
  name: { width: '55%', height: 15, borderRadius: 7 },
  address: { width: '75%', height: 11, borderRadius: 6, marginTop: 11 },
  facts: { width: '35%', height: 11, borderRadius: 6, marginTop: 9 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  slot: { flex: 1 },
  slotLabel: { width: 90, height: 11, borderRadius: 6 },
  slotValue: { width: 110, height: 14, borderRadius: 7, marginTop: 9 },
  book: { width: 88, height: 44, borderRadius: 14 },
});
