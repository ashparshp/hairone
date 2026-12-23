import React, { useCallback, useState, useEffect } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { Search, MapPin, Filter, Sun, Moon, AlertCircle } from "lucide-react-native";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Dimensions,
  Platform
} from "react-native";
import Slider from '@react-native-community/slider';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useLocation } from "../../context/LocationContext";
import { useToast } from "../../context/ToastContext";
import { ShopCard } from "../../components/ShopCard";
import { ShopCardSkeleton } from "../../components/ShopCardSkeleton";
import { ScalePress } from "../../components/ScalePress";
import Logo from "../../components/Logo";
import { UserAvatar } from "../../components/UserAvatar";
import { Image } from "expo-image";
import api from "../../services/api";
import { toggleFavoriteShop } from "../../services/favorites";
import { rememberShopCover } from "../../utils/shopImageCache";

const { width } = Dimensions.get('window');

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'hair', label: 'Haircut' },
  { id: 'beard', label: 'Beard' },
  { id: 'facial', label: 'Facial' },
  { id: 'spa', label: 'Spa' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { user, login, token } = useAuth(); // Destructure login & token for syncing
  const { colors, theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const isDark = theme === 'dark';

  const [rawShops, setRawShops] = useState([]); // Unfiltered API data
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const fetchSeq = React.useRef(0);

  // Filter States
  const [showFilters, setShowFilters] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchQuery, setSearchQuery] = useState(''); // searchText once typing pauses
  const [activeCategory, setActiveCategory] = useState('all');
  const [genderFilter, setGenderFilter] = useState('All');
  const [distanceFilter, setDistanceFilter] = useState(1); // Default 1km

  // Location Context
  const {
    location,
    locationName,
    isLocating,
    hasAttemptedLocation,
    refreshLocation
  } = useLocation();

  // Animation for Theme Toggle
  const toggleX = useSharedValue(isDark ? 28 : 0);

  useEffect(() => {
    toggleX.value = withTiming(isDark ? 28 : 0, { duration: 300 });
  }, [isDark]);

  const animatedToggleStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: toggleX.value }],
    };
  });

  useFocusEffect(
    useCallback(() => {
      fetchShops(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location, distanceFilter, genderFilter, activeCategory, searchQuery])
  );

  const shops = rawShops;

  useEffect(() => {
      const timer = setTimeout(() => setSearchQuery(searchText.trim()), 500);
      return () => clearTimeout(timer);
  }, [searchText]);

  const toggleFavorite = async (shopId: string) => {
    if (!user) return;

    try {
      const favorites = await toggleFavoriteShop(shopId);
      const updatedUser = { ...user, favorites };
      if (token) login(token, updatedUser);
    } catch (e) {
      if (__DEV__) console.log("Error toggling favorite:", e);
      showToast("Could not update favorites", "error");
    }
  };

  const fetchShops = async (silent = false) => {
    // Don't block home on GPS — fetch immediately; attach coords when available
    const seq = ++fetchSeq.current;
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams();

      if (activeCategory !== 'all') params.append('category', activeCategory);

      if (genderFilter !== 'All') {
          const typeMap: any = { 'Men': 'male', 'Women': 'female', 'Unisex': 'unisex' };
          params.append('type', typeMap[genderFilter] || 'all');
      }

      if (location) {
          params.append('lat', location.coords.latitude.toString());
          params.append('lng', location.coords.longitude.toString());
          // The end of the slider means any distance.
          if (distanceFilter < 10) params.append('radius', distanceFilter.toString());
      }

      if (searchQuery) {
          params.append('search', searchQuery);
      }

      const res = await api.get(`/shops?${params.toString()}`);
      if (seq !== fetchSeq.current) return;
      setRawShops(res.data);
      setFailed(false);
      const coverUris = (Array.isArray(res.data) ? res.data : [])
        .map((shop: any) => {
          if (shop?._id && shop?.image) rememberShopCover(shop._id, shop.image);
          return shop?.image;
        })
        .filter(Boolean);
      if (coverUris.length) {
        Image.prefetch(coverUris).catch(() => {});
      }
    } catch (e) {
      if (seq !== fetchSeq.current) return;
      if (__DEV__) console.log("Error fetching shops:", e);
      setFailed(true);
      showToast("Could not load salons", "error");
    } finally {
      if (seq === fetchSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshLocation(true), fetchShops(true)]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#000000ff' : '#f8fafc' }]}>

      {/* Header */}
      <View style={styles.header}>
        <View>
          <View style={{ marginBottom: 4 }}>
             <Logo width={100} height={40} />
          </View>
          <TouchableOpacity
            style={styles.locationRow}
            onPress={() => refreshLocation()}
          >
             <MapPin size={14} color="#f59e0b" fill="#f59e0b" />
             <Text style={[styles.locationText, { color: isDark ? '#94a3b8' : '#64748b' }]}>
               {locationName}
             </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.headerRight}>
             <TouchableOpacity
               onPress={toggleTheme}
               style={[
                 styles.themeToggle,
                 {
                    backgroundColor: isDark ? '#000000ff' : '#f1f5f9',
                    borderColor: isDark ? '#334155' : '#e2e8f0'
                 }
               ]}
             >
               <Animated.View style={[
                 styles.themeIconContainer,
                 animatedToggleStyle,
                 {
                    backgroundColor: isDark ? '#475569' : 'white'
                 }
               ]}>
                  {isDark ? <Moon size={10} color="#fcd34d" /> : <Sun size={10} color="#f59e0b" />}
               </Animated.View>
             </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/(tabs)/profile')}
            >
              <UserAvatar
                uri={user?.avatar}
                name={user?.name}
                size={40}
                borderRadius={16}
                borderWidth={2}
                borderColor={isDark ? '#334155' : 'white'}
              />
            </TouchableOpacity>
        </View>
      </View>

      {/* Main Scroll Content */}
      <FlatList
        data={(loading && !refreshing && rawShops.length === 0) || !hasAttemptedLocation ? [] : shops} // Show empty (triggers skeletons) only on initial load
        keyExtractor={(item: any) => item._id}
        renderItem={({ item, index }) => (
          <ShopCard
            shop={item}
            index={index}
            onPress={() => {
              rememberShopCover(item._id, item.image);
              router.push({
                pathname: '/salon/[id]',
                params: {
                  id: item._id,
                  name: item.name,
                  address: item.address,
                  rating: String(item.rating ?? 0),
                  reviewCount: String(item.reviewCount || 0),
                },
              });
            }}
            isFavorite={user?.favorites?.includes(item._id)}
            onToggleFavorite={toggleFavorite}
          />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListHeaderComponent={
          <>
            {/* Search Bar */}
            <View style={styles.searchSection}>
              <View style={[styles.searchBox, { backgroundColor: isDark ? '#000000ff' : '#ffffff', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>
                <Search size={18} color={isDark ? '#94a3b8' : '#cbd5e1'} />
                <TextInput
                  placeholder="Find a salon or service..."
                  placeholderTextColor={isDark ? '#64748b' : '#94a3b8'}
                  style={[styles.input, { color: isDark ? 'white' : '#0f172a' }]}
                  value={searchText}
                  onChangeText={setSearchText}
                  accessibilityLabel="Search salons or services"
                />
                <ScalePress
                  onPress={() => setShowFilters(!showFilters)}
                  style={[styles.filterBtn, showFilters && { backgroundColor: colors.buttonBackground }]}
                >
                  <Filter size={18} color={showFilters ? colors.buttonText : (isDark ? '#94a3b8' : '#cbd5e1')} />
                </ScalePress>
              </View>
            </View>

            {/* Collapsible Filters */}
            {showFilters && (
              <View style={[styles.filterContainer, { backgroundColor: isDark ? '#000000ff' : 'white', borderColor: isDark ? '#334155' : '#e2e8f0' }]}>

                {/* Gender Filter */}
                <View style={styles.filterGroup}>
                  <Text style={[styles.filterLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Gender</Text>
                  <View style={styles.chipRow}>
                    {['All', 'Men', 'Women', 'Unisex'].map(g => (
                      <ScalePress
                        key={g}
                        onPress={() => setGenderFilter(g)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: genderFilter === g ? colors.buttonBackground : (isDark ? '#334155' : '#f8fafc'),
                            borderColor: isDark ? '#334155' : '#e2e8f0'
                          }
                        ]}
                      >
                        <Text style={[
                          styles.chipText,
                          { color: genderFilter === g ? colors.buttonText : (isDark ? '#cbd5e1' : '#64748b') }
                        ]}>{g}</Text>
                      </ScalePress>
                    ))}
                  </View>
                </View>

                {/* Distance Filter */}
                <View style={styles.filterGroup}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10}}>
                     <Text style={[styles.filterLabel, { color: isDark ? '#94a3b8' : '#64748b' }]}>Distance</Text>
                     <Text style={{color: colors.tint, fontWeight: 'bold', fontSize: 12}}>
                        {distanceFilter === 10 ? 'All' : `< ${distanceFilter} km`}
                     </Text>
                  </View>
                  <View style={[
                    styles.sliderContainer,
                    {
                        backgroundColor: isDark ? '#000000ff' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#e2e8f0'
                    }
                  ]}>
                    <Slider
                      style={{width: '100%', height: 40}}
                      minimumValue={1}
                      maximumValue={10}
                      step={1}
                      value={distanceFilter}
                      onValueChange={setDistanceFilter}
                      minimumTrackTintColor={colors.tint}
                      maximumTrackTintColor={isDark ? "#334155" : "#e2e8f0"}
                      thumbTintColor={colors.tint}
                    />
                  </View>
                </View>

              </View>
            )}

            {/* Categories */}
            <View style={styles.categoriesSection}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal: 24}}>
                {CATEGORIES.map((cat) => (
                  <ScalePress
                    key={cat.id}
                    onPress={() => setActiveCategory(cat.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: activeCategory === cat.id
                           ? colors.buttonBackground
                           : (isDark ? '#000000ff' : '#ffffff'),
                        borderColor: isDark ? '#334155' : '#e2e8f0'
                      }
                    ]}
                  >
                    <Text style={[
                      styles.catText,
                      { color: activeCategory === cat.id ? colors.buttonText : (isDark ? '#94a3b8' : '#64748b') }
                    ]}>{cat.label}</Text>
                  </ScalePress>
                ))}
              </ScrollView>
            </View>

            <View style={styles.listHeader}>
              <Text style={[styles.heading, { color: isDark ? 'white' : '#0f172a' }]}>Nearby Salons</Text>
            </View>
          </>
        }
        ListEmptyComponent={
          loading || !hasAttemptedLocation ? (
            <View>
               {[1, 2, 3].map(i => <ShopCardSkeleton key={i} />)}
            </View>
          ) : failed ? (
            <View style={styles.emptyState}>
              <AlertCircle size={48} color={isDark ? '#334155' : '#cbd5e1'} />
              <Text style={[styles.emptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>Could not load salons. Check your connection.</Text>
              <ScalePress
                onPress={() => fetchShops()}
                accessibilityRole="button"
                style={[styles.retryBtn, { backgroundColor: colors.buttonBackground }]}
              >
                <Text style={{ color: colors.buttonText, fontWeight: '700' }}>Try again</Text>
              </ScalePress>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <AlertCircle size={48} color={isDark ? '#334155' : '#cbd5e1'} />
              <Text style={[styles.emptyText, { color: isDark ? '#94a3b8' : '#64748b' }]}>No salons found nearby.</Text>

              <View style={[
                styles.sliderWrapperOuter,
                {
                    backgroundColor: isDark ? '#000000ff' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0'
                }
              ]}>
                 <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10}}>
                     <Text style={[styles.filterLabel, { color: isDark ? '#94a3b8' : '#64748b', marginBottom: 0 }]}>Increase Range</Text>
                     <Text style={{color: colors.tint, fontWeight: 'bold', fontSize: 12}}>
                        {distanceFilter === 10 ? 'All' : `< ${distanceFilter} km`}
                     </Text>
                 </View>
                 <View style={[
                    styles.sliderContainer,
                    {
                        backgroundColor: isDark ? '#0f172a' : '#f8fafc',
                        borderColor: isDark ? '#334155' : '#e2e8f0'
                    }
                 ]}>
                    <Slider
                      style={{width: '100%', height: 40}}
                      minimumValue={1}
                      maximumValue={10}
                      step={1}
                      value={distanceFilter}
                      onValueChange={setDistanceFilter}
                      minimumTrackTintColor={colors.tint}
                      maximumTrackTintColor={isDark ? "#334155" : "#e2e8f0"}
                      thumbTintColor={colors.tint}
                    />
                 </View>
              </View>
            </View>
          )
        }
      />

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  locationText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  themeToggle: {
    width: 56,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    padding: 2,
    justifyContent: 'center',
  },
  themeIconContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    elevation: 2,
  },

  // Search
  searchSection: {
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  filterBtn: {
    padding: 6,
    borderRadius: 8,
  },

  // Filters
  filterContainer: {
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  filterGroup: {
    marginBottom: 16,
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
  },
  chipText: {
    fontSize: 10,
    fontWeight: 'bold',
  },

  // Categories
  categoriesSection: {
    marginBottom: 24,
  },
  catChip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
    marginRight: 12,
    borderWidth: 1,
    minWidth: 80,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  catText: {
    fontSize: 12,
    fontWeight: 'bold',
  },

  listHeader: {
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  heading: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  listContent: {
    paddingBottom: 100, // Space for bottom nav
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 40,
    opacity: 1,
    width: '100%'
  },
  retryBtn: { marginTop: 16, minHeight: 44, paddingHorizontal: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  sliderContainer: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sliderWrapperOuter: {
     width: '100%',
     paddingHorizontal: 20,
     paddingVertical: 20,
     marginTop: 20,
     marginHorizontal: 24,
     borderRadius: 16,
     borderWidth: 1,
     // Center wrapper in parent
     alignSelf: 'center',
     maxWidth: width - 48
  }

});
