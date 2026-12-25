import { useFocusEffect, useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { Plus, Scissors, Store, TrendingUp } from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { OwnerNotificationCard } from "../../components/notifications/NotificationCards";
import { Rating } from "../../components/home/Rating";
import { TodayCard } from "../../components/owner/TodayCard";
import type { Visit } from "../../components/owner/visits";
import {
  Button,
  Empty,
  Failed,
  Group,
  Header,
  ListSkeleton,
  Row,
  Screen,
  Section,
  Stale,
  TAB_BAR_SPACE,
} from "../../components/ui/Kit";
import { UserAvatar } from "../../components/UserAvatar";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import type { Barber } from "../../types";
import { getIndiaDay, parseDay } from "../../utils/date";
import { getMyShopId } from "../../utils/shop";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** A date with its own hours counts before the weekday. */
const isDayOff = (barber: any) => {
  const today = getIndiaDay();
  const special = barber.specialHours?.find((s: any) =>
    s.date?.startsWith(today),
  );
  if (special) return special.isOpen === false;
  const weekday = WEEKDAYS[parseDay(today)?.getDay() ?? 0];
  return (
    barber.weeklySchedule?.find((w: any) => w.day === weekday)?.isOpen === false
  );
};

const getDuty = (barber: any) => {
  if (!barber.isAvailable) return "Not working";
  return isDayOff(barber) ? "Day off" : "On duty";
};

export default function DashboardScreen() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
  const { user, refreshUser } = useAuth();
  const { news } = useNotifications();
  const { colors } = useTheme();
  const router = useRouter();
  const shopId = getMyShopId(user);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [shop, setShop] = useState<any>(null);
  // null when they could not be loaded.
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchVisits = useCallback(async () => {
    if (!shopId) return;
    try {
      const res = await api.get(
        `/bookings/shop/${shopId}?startDate=${getIndiaDay()}`,
      );
      setVisits(res.data || []);
    } catch (e) {
      console.log(e);
      setVisits(null);
    }
  }, [shopId]);

  const fetchShopData = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    setLoadFailed(false);
    const visitsLoaded = fetchVisits();
    try {
      const res = await api.get(`/shops/${shopId}`);
      setShop(res.data.shop);
      setBarbers(res.data.barbers);
    } catch (e) {
      console.log(e);
      setLoadFailed(true);
    } finally {
      await visitsLoaded;
      setLoading(false);
      setRefreshing(false);
    }
  }, [shopId, fetchVisits]);

  useFocusEffect(
    useCallback(() => {
      refreshUser();
      fetchShopData();
    }, [fetchShopData, refreshUser]),
  );

  // A notification about a booking arrived while the dashboard is open.
  const seenNews = useRef(news);
  useEffect(() => {
    if (seenNews.current === news) return;
    seenNews.current = news;
    fetchVisits();
  }, [news, fetchVisits]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchShopData();
  };

  const retry = () => {
    setLoading(true);
    fetchShopData();
  };

  const go = (path: string) => router.push(path as any);

  const waitingForShop = !shop && !!shopId && !loadFailed;

  if (loading || (waitingForShop && user?.applicationStatus !== "suspended")) {
    return (
      <Screen>
        <Header title="My shop" />
        <ListSkeleton />
      </Screen>
    );
  }

  if (user?.applicationStatus === "suspended") {
    const handleReapply = async () => {
      try {
        setLoading(true);
        await api.post("/admin/reapply");
        Alert.alert(
          "Request sent",
          "We will look at your shop again and let you know.",
        );
        await refreshUser();
        fetchShopData();
      } catch {
        Alert.alert("Not sent", "Your request was not sent. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    return (
      <Screen>
        <Header title="My shop" />
        <Group>
          <View style={styles.message}>
            <Text style={[styles.messageTitle, { color: colors.text }]}>
              Your shop is suspended
            </Text>
            <Text style={[styles.messageText, { color: colors.textMuted }]}>
              Customers cannot find or book it now. You can ask us to look at it
              again.
            </Text>
          </View>
          {user.suspensionReason ? (
            <View style={styles.message}>
              <Text style={[styles.messageText, { color: colors.textMuted }]}>
                Reason
              </Text>
              <Text style={[styles.messageText, { color: colors.text }]}>
                {user.suspensionReason}
              </Text>
            </View>
          ) : null}
        </Group>
        <Button
          label="Ask for a review"
          onPress={handleReapply}
          style={styles.review}
        />
      </Screen>
    );
  }

  if (!shop && shopId) {
    return (
      <Screen>
        <Header title="My shop" />
        <Failed title="Your shop did not load" onRetry={retry} />
      </Screen>
    );
  }

  if (!shop) {
    return (
      <Screen>
        <Header title="My shop" />
        <Empty
          icon={Store}
          title="You are approved"
          text={`Create your shop now, so customers can find and book ${user?.businessName || "it"}.`}
          action="Create shop"
          onAction={() => go("/salon/create-shop")}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        ref={list}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.textMuted}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.head}>
          <Text
            style={[styles.name, { color: colors.text }]}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {shop.name}
          </Text>
          <View style={styles.place}>
            <Text
              style={[styles.address, { color: colors.textMuted }]}
              numberOfLines={2}
            >
              {shop.address}
            </Text>
            {/* A new shop has no rating yet. */}
            {shop.rating > 0 ? <Rating rating={shop.rating} /> : null}
          </View>
        </View>

        {loadFailed ? <Stale onRetry={fetchShopData} /> : null}

        {/* The gap only counts while there is a notification card. */}
        <View style={styles.cards}>
          <View style={styles.wide}>
            <TodayCard
              visits={visits}
              onRetry={fetchVisits}
              onOpenToday={() => go("/salon/shop-schedule")}
              onOpenUpcoming={() => go("/salon/shop-schedule?filter=upcoming")}
              onAddWalkIn={() => go("/salon/shop-schedule?add=1")}
            />
          </View>
          <OwnerNotificationCard />
        </View>

        <Section title="Your shop" />
        <Group>
          <Row
            icon={TrendingUp}
            title="Revenue"
            subtitle="Earnings and payments"
            onPress={() => go("/salon/revenue-stats")}
          />
          <Row
            icon={Scissors}
            title="Services"
            subtitle={
              shop.services?.length ? "Menu and prices" : "Add your first service"
            }
            onPress={() => go("/salon/manage-services")}
          />
          <Row
            icon={Store}
            title="Shop details"
            subtitle="Photo, location and booking rules"
            onPress={() => go("/salon/shop-details")}
          />
        </Group>

        <Section title="Team" />
        <Group>
          {barbers.map((barber) => {
            const duty = getDuty(barber);
            return (
              <Row
                key={barber._id}
                left={
                  <UserAvatar uri={barber.avatar} name={barber.name} size={40} />
                }
                title={barber.name}
                subtitle={`${barber.startHour} – ${barber.endHour}`}
                valueNote={duty}
                valueNoteTone={duty === "On duty" ? "success" : "muted"}
                onPress={() =>
                  router.push({
                    pathname: "/salon/manage-barber",
                    params: { barberId: barber._id },
                  } as any)
                }
              />
            );
          })}
          <Row
            left={
              <View style={[styles.plus, { backgroundColor: colors.surfaceSoft }]}>
                <Plus size={20} color={colors.text} />
              </View>
            }
            title={barbers.length ? "Add a barber" : "Add your first barber"}
            subtitle={
              barbers.length ? undefined : "Customers can book as soon as you have one"
            }
            chevron={false}
            onPress={() => go("/salon/manage-barber")}
          />
        </Group>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  head: { paddingHorizontal: 20, paddingTop: 12 },
  name: { fontSize: 28, lineHeight: 34, fontWeight: "bold", letterSpacing: -0.4 },
  place: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 2,
  },
  address: { flex: 1, fontSize: 14, lineHeight: 20 },
  cards: { gap: 12, paddingHorizontal: 20 },
  wide: { marginHorizontal: -20 },
  // As big as the pictures of the barbers above it.
  plus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  message: { padding: 16 },
  messageTitle: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  messageText: { fontSize: 15, lineHeight: 21 },
  review: { marginHorizontal: 20, marginTop: 16 },
});
