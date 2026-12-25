import { CalendarClock, CheckCircle, ChevronRight, Clock, MapPin, Phone, QrCode, Star, X } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBooking } from '../../context/BookingContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { FadeInView } from '../../components/AnimatedViews';
import { BookingAction, BookingActionRow } from '../../components/BookingActionRow';
import { BookingTicket } from '../../components/BookingTicket';
import { TicketModal } from '../../components/TicketModal';
import { Button, Field, Group, Header, InfoRow, Section } from '../../components/ui/Kit';
import { indiaMoment } from '../../utils/date';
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
  const { myBookings, bookingsError, cancelBooking, fetchBookings } = useBooking();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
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
  
  const [cancelData, setCancelData] = useState({
    title: '',
    message: '',
    creditAmount: 0,
    isLate: false,
  });

  // --- FIX: SAFE CHECK (myBookings || []) ---
  const safeBookings = myBookings || [];

  const activeBookings = safeBookings.filter(isActiveBooking).sort(byStartTime);
  const pastBookings = safeBookings
    .filter((b: any) => !isActiveBooking(b) && b.status !== 'blocked')
    .sort((a, b) => byStartTime(b, a));

  const idOf = (b: any): string => b._id || b.id;
  // The next visit is open until the customer picks a later one.
  const openBooking: any =
    activeBookings.find((b) => idOf(b) === openId) || activeBookings[0];

  const openReview = (booking: any) => {
    setSelectedBooking(booking);
    setRating(0);
    setReviewComment('');
    setWindowError('');
    setReviewModalVisible(true);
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
    const rawCredit = getCancelCreditPreview(booking);
    // Match server: no wallet credit inside the 2-hour late window.
    const creditAmount = isLate ? 0 : rawCredit;

    setSelectedBooking(booking);
    setWindowError('');
    setCancelData({
        title: isLate ? "Late cancellation" : "Cancel booking",
        message: isLate
          ? rawCredit > 0
            ? "This starts in less than 2 hours. You can still cancel, but prepaid amounts will not be credited back."
            : "This starts in less than 2 hours. Frequent late cancellations may flag your account."
          : creditAmount > 0
            ? "Cancel this booking? The prepaid amount will be credited to your HairOne account."
            : "Cancel this booking? Frequent cancellations may flag your account.",
        creditAmount,
        isLate,
    });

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

  const closeCancel = () => {
    if (!cancelling) setCancelModalVisible(false);
  };

  const closeReview = () => {
    if (!submittingReview) setReviewModalVisible(false);
  };

  const openChangeTime = (booking: any) => {
    setCancelModalVisible(false);
    // Coming back, this visit is still the open one.
    setOpenId(idOf(booking));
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
        : booking === activeBookings[0]
          ? 'Next visit'
          : 'Upcoming visit';

    const actions: BookingAction[] = [
      { label: 'Directions', icon: MapPin, onPress: () => handleDirections(booking) },
    ];
    if (phone) {
      actions.push({ label: 'Call salon', icon: Phone, onPress: () => handleCall(phone) });
    }

    return (
      <FadeInView key={idOf(booking)} duration={250}>
        <View style={[styles.openCard, cardColors]}>
          <View style={styles.openBody}>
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
                <TouchableOpacity
                  style={[styles.mainBtn, styles.ticketBtn, { backgroundColor: colors.buttonBackground }]}
                  onPress={() => openTicket(booking)}
                  accessibilityRole="button"
                >
                  <QrCode size={18} color={colors.buttonText} />
                  <Text style={[styles.mainBtnText, { color: colors.buttonText }]}>Show ticket</Text>
                </TouchableOpacity>
              )
            )}
          </View>
          <BookingActionRow actions={actions} />
        </View>
        {!isCheckedIn && (
          <View style={styles.changeRow}>
            {canChangeTime(booking, now) && (
              <TouchableOpacity
                style={[styles.changeBtn, cardColors]}
                onPress={() => openChangeTime(booking)}
                accessibilityRole="button"
              >
                <CalendarClock size={16} color={colors.text} />
                <Text style={[styles.linkText, { color: colors.text }]}>Change time</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.cancelLink}
              onPress={() => initiateCancel(booking)}
              accessibilityRole="button"
            >
              <Text style={[styles.linkText, { color: colors.textMuted }]}>Cancel this booking</Text>
            </TouchableOpacity>
          </View>
        )}
      </FadeInView>
    );
  };

  const renderEmpty = () => {
    if (!loaded) return <ActivityIndicator color={colors.textMuted} style={{ marginVertical: 48 }} />;
    // A failed load is not the same as having no visits.
    if (bookingsError) return null;
    return (
      <View style={[styles.openCard, styles.emptyCard, cardColors]}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>No visits booked</Text>
        <Text style={[styles.body, styles.emptyText, { color: colors.textMuted }]}>
          {pastBookings.length > 0
            ? 'Book again from a past visit, or find somewhere new.'
            : 'Your next visit and its ticket will show here.'}
        </Text>
        <TouchableOpacity
          style={[styles.mainBtn, { backgroundColor: colors.buttonBackground }]}
          onPress={() => router.push('/(tabs)/home' as any)}
          accessibilityRole="button"
        >
          <Text style={[styles.mainBtnText, { color: colors.buttonText }]}>Find a salon</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <>
    <View style={[styles.container, {backgroundColor: colors.background}]}>
        {/* paddingBottom leaves room for the floating tab bar */}
        <ScrollView
          contentContainerStyle={{paddingTop: insets.top, paddingBottom: 120}}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.tint}
            />
          }
        >
            <Header title="Bookings" />

            {bookingsError && (
              <View style={styles.errorBox}>
                <Text style={[styles.body, { color: colors.statusDanger }]}>{bookingsError}</Text>
                <TouchableOpacity style={styles.link} onPress={onRefresh} accessibilityRole="button">
                  <Text style={[styles.linkText, styles.underline, { color: colors.text }]}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}

            {openBooking ? renderOpenBooking(openBooking) : renderEmpty()}

            {activeBookings.filter((b) => b !== openBooking).map((booking: any) => (
              <TouchableOpacity
                key={idOf(booking)}
                style={[styles.openCard, styles.laterRow, cardColors]}
                onPress={() => setOpenId(idOf(booking))}
                accessibilityRole="button"
                accessibilityHint="Shows this booking’s details"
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
                <ChevronRight size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ))}

            {pastBookings.length > 0 && (
              <>
                <Section title="Past visits" />
                <Group>
                  {pastBookings.map((booking: any) => (
                    <View key={idOf(booking)} style={styles.pastRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: colors.text }]}>
                          {getShop(booking).name || 'Salon'}
                        </Text>
                        <Text style={[styles.rowSub, { color: colors.textMuted }]}>{formatServices(booking)}</Text>
                        <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                          {formatBookingDay(booking.date)}, {formatPastStatus(booking)}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <TouchableOpacity style={styles.link} onPress={() => handleRebook(booking)} accessibilityRole="button">
                          <Text style={[styles.linkText, styles.underline, { color: colors.text }]}>Book again</Text>
                        </TouchableOpacity>
                        {booking.status === 'completed' && !booking.isRated && (
                          <TouchableOpacity style={styles.link} onPress={() => openReview(booking)} accessibilityRole="button">
                            <Text style={[styles.linkText, styles.underline, { color: colors.text }]}>Rate visit</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  ))}
                </Group>
              </>
            )}
        </ScrollView>
    </View>

    {/* --- 1. TICKET MODAL --- */}
    <TicketModal
      booking={selectedBooking}
      visible={ticketModalVisible}
      onClose={() => setTicketModalVisible(false)}
    />

    {/* --- 2. CUSTOM ALERT MODAL (CANCEL) --- */}
    <Modal visible={cancelModalVisible} transparent animationType="fade" onRequestClose={closeCancel}>
        <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, {backgroundColor: colors.card, borderColor: colors.border}]}>
                <Text style={[styles.heading2, { color: colors.text }]} accessibilityRole="header">{cancelData.title}</Text>
                <Text style={[styles.windowText, { color: colors.textMuted }]}>{cancelData.message}</Text>

                {cancelData.creditAmount > 0 && (
                  <View style={[styles.creditBox, { backgroundColor: colors.surfaceSoft }]}>
                    <InfoRow strong label="Account credit" value={formatMoney(cancelData.creditAmount)} />
                  </View>
                )}

                {windowError ? (
                    <Text style={[styles.windowError, { color: colors.statusDanger }]} accessibilityRole="alert">{windowError}</Text>
                ) : null}

                <View style={styles.windowButtons}>
                    <Button kind="dangerPlain" label="Cancel booking" onPress={confirmCancel} busy={cancelling} />
                    <Button kind="plain" label="Keep booking" onPress={closeCancel} disabled={cancelling} />
                    {selectedBooking && canChangeTime(selectedBooking, now) && (
                      <TouchableOpacity
                        style={styles.changeInstead}
                        onPress={() => openChangeTime(selectedBooking)}
                        disabled={cancelling}
                        accessibilityRole="button"
                      >
                          <Text style={[styles.linkText, { color: colors.text }]}>Change the time instead</Text>
                      </TouchableOpacity>
                    )}
                </View>
            </View>
        </View>
    </Modal>

    {/* --- 3. REVIEW MODAL --- */}
    <Modal visible={reviewModalVisible} transparent animationType="fade" onRequestClose={closeReview}>
       <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
       <ScrollView
          style={styles.reviewScroll}
          contentContainerStyle={styles.reviewScrollContent}
          keyboardShouldPersistTaps="handled"
       >
          <View style={[styles.modalContent, {backgroundColor: colors.card, borderColor: colors.border}]}>
             <View style={styles.windowTop}>
                <Text style={[styles.heading2, {color: colors.text}]} accessibilityRole="header">Rate your visit</Text>
                <TouchableOpacity
                   style={styles.closeBtn}
                   onPress={closeReview}
                   disabled={submittingReview}
                   accessibilityRole="button"
                   accessibilityLabel="Close"
                >
                   <X size={22} color={colors.text} />
                </TouchableOpacity>
             </View>
             <Text style={[styles.windowText, { color: colors.textMuted }]}>How was {getShop(selectedBooking).name || 'the salon'}?</Text>
             <View style={styles.stars}>
                {[1,2,3,4,5].map(star => (
                   <TouchableOpacity
                      key={star}
                      style={styles.star}
                      onPress={() => { setRating(star); setWindowError(''); }}
                      accessibilityRole="button"
                      accessibilityLabel={star === 1 ? '1 star' : `${star} stars`}
                      accessibilityState={{ selected: star === rating }}
                   >
                      <Star size={32} color={star <= rating ? colors.ratingStar : colors.borderSoft} fill={star <= rating ? colors.ratingStar : 'transparent'} />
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
                containerStyle={styles.reviewField}
             />

             {windowError ? (
                <Text style={[styles.windowError, { color: colors.statusDanger }]} accessibilityRole="alert">{windowError}</Text>
             ) : null}

             <Button label="Send review" onPress={submitReview} busy={submittingReview} />
          </View>
       </ScrollView>
       </KeyboardAvoidingView>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heading2: { fontSize: 18, fontWeight: '700' },
  openCard: { marginHorizontal: 20, marginBottom: 12, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  openBody: { padding: 20 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusText: { fontSize: 14, fontWeight: '600' },
  when: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5, marginTop: 6, marginBottom: 4 },
  body: { fontSize: 14, lineHeight: 20 },
  todayTicket: { borderTopWidth: 1, marginTop: 16, paddingTop: 16 },
  mainBtn: { minHeight: 50, borderRadius: 14, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  ticketBtn: { marginTop: 16 },
  mainBtnText: { fontSize: 16, fontWeight: '700' },
  // Side by side, or below each other when the phone uses large text.
  changeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginHorizontal: 20, marginBottom: 12 },
  changeBtn: { flexGrow: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  cancelLink: { flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  changeInstead: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginBottom: -8 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '600' },
  underline: { textDecorationLine: 'underline' },
  laterRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  emptyCard: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 28 },
  emptyText: { textAlign: 'center', marginTop: 4, marginBottom: 16 },
  errorBox: { paddingHorizontal: 20, marginBottom: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  reviewScroll: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  reviewScrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  windowError: { fontSize: 14, lineHeight: 20, marginTop: 14, marginBottom: 14 },
  // Keeps the cross in the corner while its touch area is 44 wide.
  closeBtn: { width: 44, height: 44, margin: -10, alignItems: 'center', justifyContent: 'center' },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalContent: { padding: 20, borderRadius: 18, borderWidth: 1, width: '100%', maxWidth: 420, alignSelf: 'center' },
  windowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  windowText: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  windowButtons: { gap: 10, marginTop: 20 },
  creditBox: { borderRadius: 14, marginTop: 16 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginVertical: 18 },
  reviewField: { marginBottom: 16 },
});
