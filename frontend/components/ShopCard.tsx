import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Heart } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { Rating } from './home/Rating';
import { formatDistance, formatRating, formatShopType } from './home/shopText';
import { RemoteImage } from './RemoteImage';
import { ScalePress } from './ScalePress';

interface ShopCardProps {
  shop: any;
  onPress: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
}

export const ShopCard: React.FC<ShopCardProps> = ({
  shop,
  onPress,
  isFavorite,
  onToggleFavorite,
}) => {
  const { colors } = useTheme();
  const rating = formatRating(shop.rating);
  const facts = [formatDistance(shop.distance), formatShopType(shop.type)]
    .filter(Boolean)
    .join(' · ');
  const free = shop.nextAvailableSlot;

  return (
    <View style={styles.wrap}>
      <ScalePress
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={[
          shop.name,
          rating ? `rated ${rating}` : 'new',
          shop.address,
          facts,
          free ? `next free time today ${free}` : 'no free time today',
          'Book',
        ].join(', ')}
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <RemoteImage
          uri={shop.image}
          recyclingKey={shop._id}
          style={[styles.image, { backgroundColor: colors.surfaceStrong }]}
          resizeMode="cover"
        />

        <View style={styles.content}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
              {shop.name}
            </Text>
            <View style={styles.rating}>
              <Rating rating={shop.rating} count={shop.reviewCount} />
            </View>
          </View>
          <Text style={[styles.detail, { color: colors.textMuted }]} numberOfLines={1}>
            {shop.address}
          </Text>
          <Text style={[styles.detail, { color: colors.textMuted }]} numberOfLines={1}>
            {facts}
          </Text>
        </View>

        <View style={[styles.footer, { borderTopColor: colors.border }]}>
          <View style={styles.slot}>
            <Text style={[styles.slotLabel, { color: colors.textMuted }]}>
              {free ? 'Next free time' : 'No free time today'}
            </Text>
            <Text style={[styles.slotValue, { color: colors.text }]}>
              {free ? `Today, ${free}` : 'See other days'}
            </Text>
          </View>
          {/* The whole card is the button; this only shows where a tap leads. */}
          <View style={[styles.book, { backgroundColor: colors.buttonBackground }]}>
            <Text style={[styles.bookText, { color: colors.buttonText }]}>Book</Text>
          </View>
        </View>
      </ScalePress>

      <TouchableOpacity
        style={styles.heart}
        onPress={() => onToggleFavorite?.(shop._id)}
        accessibilityRole="button"
        accessibilityLabel={
          isFavorite ? `Remove ${shop.name} from saved` : `Save ${shop.name}`
        }
        accessibilityState={{ selected: !!isFavorite }}
      >
        <Heart
          size={20}
          color={colors.white}
          fill={isFavorite ? colors.white : colors.transparent}
        />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 20, marginBottom: 16 },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  image: { width: '100%', height: 168 },
  heart: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, paddingBottom: 14 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 2 },
  name: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2 },
  rating: { minHeight: 24, justifyContent: 'center' },
  detail: { fontSize: 14, lineHeight: 20 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  slot: { flex: 1 },
  slotLabel: { fontSize: 13, lineHeight: 18 },
  slotValue: { fontSize: 16, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  book: {
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookText: { fontSize: 15, fontWeight: '700' },
});
