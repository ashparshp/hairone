import { CalendarClock, CheckCircle, ChevronDown, ChevronUp, Clock, MapPin, Phone, QrCode, Star } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useScrollToTop } from '@react-navigation/native';
import { useBooking } from '../../context/BookingContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { FadeInView } from '../../components/AnimatedViews';
import { BookingAction, BookingActionRow } from '../../components/BookingActionRow';
import { BookingTicket } from '../../components/BookingTicket';
import { TicketModal } from '../../components/TicketModal';
import { Button, Failed, Field, Group, Header, ListSkeleton, once, PRESSED, Screen, Section, Stale, TAB_BAR_SPACE } from '../../components/ui/Kit';
import { Sheet } from '../../components/ui/Sheet';
import { indiaMoment } from '../../utils/date';
import { tick } from '../../utils/haptics';
import { formatMoney } from '../../utils/money';
import { rememberShopCover } from '../../utils/shopImageCache';
import { createReview } from '../../services/api';
import { openDirections } from '../../utils/bookingActions';
import { useNow } from '../../utils/useNow';
import { describeProblem } from '../../utils/useRequest';
import {
  BookingLike,
  byStartTime,
  canChangeTime,
  formatBookingDay,
  formatPastStatus,
  formatPayment,
  formatRelativeDay,
  formatServices,
  getBarberName,
  getShop,
  getShopPhone,
  isActiveBooking,
  isBookingToday,
} from '../../utils/bookingDisplay';

export default function BookingsScreen() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
  const { myBookings, bookingsError, cancelBooking, fetchBookings } = useBooking();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();
  // Later visits the customer opened. The next visit is always open.
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  
  // Refresh when focused
  useFocusEffect(
    useCallback(() => {
        if(fetchBookings) fetchBookings().finally(() => setLoaded(true));
    }, [fetchBookings])
  );

  const retry = () => {
    setLoaded(false);
    fetchBookings().finally(() => setLoaded(true));
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchBookings();
    } finally {
      setRefreshing(false);
    }
  };
  
  // --- MODAL STATES ---
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [ticketModalVisible, setTicketModalVisible] = useState(false);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  
  const [selectedBooking, setSelectedBooking] = useState<any>(null);
  const [rating, setRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  // Shown inside the open window; a toast would be hidden behind it.
  const [windowError, setWindowError] = useState('');
  
  const [cancelText, setCancelText] = useState('');

  // --- FIX: SAFE CHECK (myBookings || []) ---
  const safeBookings = myBookings || [];

  const activeBookings = safeBookings.filter(isActiveBooking).sort(byStartTime);
  const pastBookings = safeBookings
    .filter((b: any) => !isActiveBooking(b) && b.status !== 'blocked')
    .sort((a, b) => byStartTime(b, a));

  const idOf = (b: any): string => b._id || b.id;
  const toggleOpen = (id: string) =>
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  const openReview = (booking: any) => {
    setSelectedBooking(booking);
    setRating(0);
    setReviewComment('');
    setWindowError('');
    setReviewModalVisible(true);
  };

  const chooseRating = (star: number) => {
    if (star !== rating) tick();
    setRating(star);
    setWindowError('');
  };

  const submitReview = async () => {
    if (rating === 0) return setWindowError('Please choose a rating');
    setWindowError('');
    setSubmittingReview(true);
    try {
        await createReview({
            bookingId: selectedBooking._id || selectedBooking.id,
            rating,
            comment: reviewComment
        });
        setReviewModalVisible(false);
        if(fetchBookings) fetchBookings(); // Refresh to hide Rate button
        showToast('Thanks for your feedback!', 'success');
    } catch (error: any) {
        setWindowError(error.response?.data?.error || describeProblem(error));
    } finally {
        setSubmittingReview(false);
    }
  };

  const openTicket = (booking: any) => {
    setSelectedBooking(booking);
    setTicketModalVisible(true);
  };

  const getCancelCreditPreview = (booking: any) => {
    const paymentMethod = (booking.paymentMethod || 'CASH').toUpperCase();
    const finalPrice = booking.finalPrice ?? booking.totalPrice ?? booking.price ?? 0;
    const walletCreditApplied = booking.walletCreditApplied || 0;
    const isOnlinePaid =
      paymentMethod === 'ONLINE' ||
      Boolean(booking.razorpayPaymentId || booking.paymentOrderId);

    if (isOnlinePaid && finalPrice > 0) return finalPrice;
    if (walletCreditApplied > 0) return walletCreditApplied;
    return 0;
  };

  // --- CANCELLATION LOGIC ---
  const initiateCancel = (booking: any) => {
    const hoursUntil = (indiaMoment(booking.date, booking.startTime) - Date.now()) / (1000 * 60 * 60);
    // Until the salon has accepted, cancelling is never late. A visit it had
    // accepted before it was moved counts as accepted.
    const isLate = (booking.status !== 'pending' || booking.wasAccepted) && hoursUntil < 2;
    const prepaid = getCancelCreditPreview(booking);

    setSelectedBooking(booking);
    setWindowError('');
    // Match server: nothing is credited back when it is late.
    setCancelText(
      isLate
        ? prepaid > 0
          ? 'This starts in less than 2 hours, so what you have paid will not be credited back.'
          : 'This starts in less than 2 hours. Frequent late cancellations may flag your account.'
        : prepaid > 0
          ? `${formatMoney(prepaid)} will be credited to your HairOne account.`
          : 'Frequent cancellations may flag your account.',
    );

    setCancelModalVisible(true);
  };

  const confirmCancel = async () => {
      if (!selectedBooking || cancelling) return;
      setWindowError('');
      setCancelling(true);
      try {
        await cancelBooking(selectedBooking._id || selectedBooking.id);
        setCancelModalVisible(false);
      } catch (error) {
        setWindowError(describeProblem(error));
      } finally {
        setCancelling(false);
      }
  };

  const openChangeTime = (booking: any) => {
    setCancelModalVisible(false);
    // Coming back, this visit is still open, also when it is no longer the next.
    setOpenIds((ids) => [...ids.filter((i) => i !== idOf(booking)), idOf(booking)]);
    router.push({
      pathname: '/salon/reschedule',
      params: { bookingId: idOf(booking) },
    } as any);
  };

  const handleRebook = (booking: any) => {
    const shop = typeof booking.shopId === 'object' ? booking.shopId : null;
    const shopId = shop?._id || booking.shopId;
    if (!shopId) return;
    if (shop?.image) rememberShopCover(shopId, shop.image);
    if (shop?.name) {
      router.push({
        pathname: '/salon/[id]',
        params: {
          id: String(shopId),
          name: shop.name,
          address: shop.address || '',
          rating: String(shop.rating ?? 0),
          reviewCount: String(shop.reviewCount || 0),
          rebook: JSON.stringify(booking.serviceNames || []),
        },
      } as any);
      return;
    }
    router.push({
      pathname: '/salon/[id]',
      params: {
        id: String(shopId),
        rebook: JSON.stringify(booking.serviceNames || []),
      },
    } as any);
  };

  const handleCall = async (phone: string) => {
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      showToast('Could not open the phone app', 'error');
    }
  };

  const handleDirections = async (booking: BookingLike) => {
    try {
      await openDirections(booking);
    } catch {
      showToast('Could not open maps', 'error');
    }
  };

  const cardColors = { backgroundColor: colors.card, borderColor: colors.border };

  const renderOpenBooking = (booking: any) => {
    const isNext = booking === activeBookings[0];
    const isPending = booking.status === 'pending';
    const isCheckedIn = booking.status === 'checked-in';
    const barberName = getBarberName(booking);
    const phone = getShopPhone(booking);

    const StatusIcon = isPending ? Clock : isCheckedIn ? CheckCircle : null;
    const statusColor = isPending
      ? colors.statusWarning
      : isCheckedIn
        ? colors.statusSuccess
        : colors.textMuted;
    const statusText = isPending
      ? 'Waiting for the salon'
      : isCheckedIn
        ? 'You’re checked in'
        : isNext
          ? 'Next visit'
          : 'Upcoming visit';

    const actions: BookingAction[] = [
      { label: 'Directions', icon: MapPin, onPress: () => handleDirections(booking) },
    ];
    if (phone) {
      actions.push({ label: 'Call salon', icon: Phone, onPress: () => handleCall(phone) });
    }

    const heading = (
      <>
        <View style={styles.statusRow}>
          {StatusIcon && <StatusIcon size={16} color={statusColor} />}
          <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
        </View>
        <Text style={[styles.when, { color: colors.text }]}>
          {formatRelativeDay(booking.date)}, {booking.startTime}
        </Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>
          {formatBookingDay(booking.date)}{barberName ? ` with ${barberName}` : ''}
        </Text>
      </>
    );

    return (
      <FadeInView key={idOf(booking)} duration={250}>
        <View style={[styles.openCard, cardColors]}>
          <View style={styles.openBody}>
            {isNext ? heading : (
              <TouchableOpacity
                style={styles.openHead}
                onPress={once(() => toggleOpen(idOf(booking)))}
                activeOpacity={PRESSED}
                accessibilityRole="button"
                aria-expanded
              >
                <View style={{ flex: 1 }}>{heading}</View>
                <ChevronUp size={20} color={colors.textMuted} />
              </TouchableOpacity>
            )}

            <Text style={[styles.rowTitle, { color: colors.text, marginTop: 14 }]}>
              {getShop(booking).name || 'Your salon'}
            </Text>
            <Text style={[styles.body, { color: colors.textMuted }]}>{formatServices(booking)}</Text>
            <Text style={[styles.body, { color: colors.text }]}>{formatPayment(booking)}</Text>

            {!isPending && !isCheckedIn && (
              isBookingToday(booking) ? (
                <View style={[styles.todayTicket, { borderTopColor: colors.border }]}>
                  <BookingTicket
                    bookingId={idOf(booking)}
                    bookingKey={booking.bookingKey}
                  />
                </View>
              ) : (
                <Button
                  label="Show ticket"
                  icon={QrCode}
                  onPress={() => openTicket(booking)}
                  style={styles.ticketBtn}
                />
              )
            )}
          </View>
          <BookingActionRow actions={actions} />
        </View>
        {!isCheckedIn && (
          <View style={styles.changeRow}>
            {canChangeTime(booking, now) && (
              <Button
                kind="outline"
                size="small"
                icon={CalendarClock}
                label="Change time"
                onPress={() => openChangeTime(booking)}
                style={styles.changeBtn}
              />
            )}
            <Button
              kind="outline"
              size="small"
              label="Cancel booking"
              onPress={() => initiateCancel(booking)}
              style={styles.changeBtn}
            />
          </View>
        )}
      </FadeInView>
    );
  };

  const renderLaterBooking = (booking: any) => (
    <TouchableOpacity
      key={idOf(booking)}
      style={[styles.openCard, styles.laterRow, cardColors]}
      onPress={once(() => toggleOpen(idOf(booking)))}
      activeOpacity={PRESSED}
      accessibilityRole="button"
      aria-expanded={false}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>
          {formatBookingDay(booking.date)}, {booking.startTime}
        </Text>
        <Text style={[styles.rowSub, { color: colors.textMuted }]}>
          {getShop(booking).name || 'Your salon'}
          {booking.status === 'pending' ? ', waiting for the salon' : ''}
        </Text>
      </View>
      <ChevronDown size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );

  const renderPastBooking = (booking: any) => (
    <View key={idOf(booking)} style={styles.pastRow}>
      <Text style={[styles.rowTitle, { color: colors.text }]}>
        {getShop(booking).name || 'Salon'}
      </Text>
      <Text style={[styles.rowSub, { color: colors.textMuted }]}>{formatServices(booking)}</Text>
      <Text style={[styles.rowSub, { color: colors.textMuted }]}>
        {formatBookingDay(booking.date)}, {formatPastStatus(booking)}
      </Text>
      <View style={styles.pastButtons}>
        <Button kind="plain" size="small" label="Book again" onPress={() => handleRebook(booking)} />
        {booking.status === 'completed' && !booking.isRated && (
          <Button kind="plain" size="small" label="Rate visit" onPress={() => openReview(booking)} />
        )}
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={[styles.openCard, styles.emptyCard, cardColors]}>
      <Text style={[styles.rowTitle, { color: colors.text }]}>No visits booked</Text>
      <Text style={[styles.body, styles.emptyText, { color: colors.textMuted }]}>
        {pastBookings.length > 0
          ? 'Book again from a past visit, or find somewhere new.'
          : 'Your next visit and its ticket will show here.'}
      </Text>
      <Button label="Find a salon" onPress={() => router.push('/(tabs)/home' as any)} />
    </View>
  );

  const renderVisits = () => {
    if (activeBookings.length === 0 && pastBookings.length === 0) {
      if (!loaded) return <ListSkeleton rows={4} />;
      if (bookingsError) return <Failed title="Your bookings did not load" onRetry={retry} />;
    }
    return (
      <>
        {bookingsError ? <Stale onRetry={onRefresh} /> : null}

        {activeBookings.length === 0 ? renderEmpty() : null}
        {activeBookings.map((booking, index) =>
          index === 0 || openIds.includes(idOf(booking))
            ? renderOpenBooking(booking)
            : renderLaterBooking(booking),
        )}

        {pastBookings.length > 0 && (
          <>
            <Section title="Past visits" />
            <Group>{pastBookings.map(renderPastBooking)}</Group>
          </>
        )}
      </>
    );
  };

  return (
    <>
    <Screen>
        <Header title="Bookings" />
        <ScrollView
          ref={list}
          contentContainerStyle={{paddingBottom: TAB_BAR_SPACE}}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.tint}
            />
          }
        >
            {renderVisits()}
        </ScrollView>
    </Screen>

    <TicketModal
      booking={selectedBooking}
      visible={ticketModalVisible}
      onClose={() => setTicketModalVisible(false)}
    />

    <Sheet
      visible={cancelModalVisible}
      title="Cancel this booking?"
      text={cancelText}
      error={windowError}
      cancelLabel="Keep booking"
      confirmLabel="Cancel booking"
      busy={cancelling}
      onConfirm={confirmCancel}
      onClose={() => setCancelModalVisible(false)}
    >
      {selectedBooking && canChangeTime(selectedBooking, now) ? (
        <Button
          kind="outline"
          icon={CalendarClock}
          label="Change the time instead"
          onPress={() => openChangeTime(selectedBooking)}
          disabled={cancelling}
        />
      ) : null}
    </Sheet>

    <Sheet
      visible={reviewModalVisible}
      title="Rate your visit"
      text={`How was ${getShop(selectedBooking).name || 'the salon'}?`}
      error={windowError}
      cancelLabel="Not now"
      confirmLabel="Send review"
      busy={submittingReview}
      onConfirm={submitReview}
      onClose={() => setReviewModalVisible(false)}
    >
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            style={styles.star}
            onPress={() => chooseRating(star)}
            activeOpacity={PRESSED}
            accessibilityRole="button"
            accessibilityLabel={star === 1 ? '1 star' : `${star} stars`}
            accessibilityState={{ selected: star === rating }}
          >
            <Star
              size={32}
              color={star <= rating ? colors.ratingStar : colors.textMuted}
              fill={star <= rating ? colors.ratingStar : 'transparent'}
            />
          </TouchableOpacity>
        ))}
      </View>
      <Field
        accessibilityLabel="Your review"
        placeholder="Tell others about it (optional)"
        multiline
        numberOfLines={3}
        value={reviewComment}
        onChangeText={setReviewComment}
      />
    </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  openCard: { marginHorizontal: 20, marginBottom: 12, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  openBody: { padding: 20 },
  openHead: { flexDirection: 'row', gap: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusText: { fontSize: 14, fontWeight: '600' },
  when: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5, marginTop: 6, marginBottom: 4 },
  body: { fontSize: 14, lineHeight: 20 },
  todayTicket: { borderTopWidth: 1, marginTop: 16, paddingTop: 16 },
  ticketBtn: { marginTop: 16 },
  changeRow: { flexDirection: 'row', gap: 8, marginHorizontal: 20, marginBottom: 20 },
  // Less room at the sides, so both labels fit on one line on small phones.
  changeBtn: { flex: 1, paddingHorizontal: 8 },
  laterRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  pastRow: { paddingHorizontal: 20, paddingVertical: 16 },
  pastButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  emptyCard: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 28 },
  emptyText: { textAlign: 'center', marginTop: 4, marginBottom: 16 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
});
