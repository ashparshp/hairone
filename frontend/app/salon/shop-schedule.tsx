import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, RefreshControl, Modal, TextInput, Alert, KeyboardAvoidingView, ScrollView, Platform, SectionList, Linking, AppState
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { FadeInView } from '../../components/AnimatedViews';
import {
  OwnerActionButton,
  OwnerCard,
  OwnerFailed,
  OwnerFilterChip,
  OwnerScreen,
  OwnerScreenHeader,
  OwnerStatusBadge,
  ownerStyles,
} from '../../components/owner/OwnerUI';
import api from '../../services/api';
import { Check, Clock, Plus, User, X, Calendar as CalendarIcon, Phone } from 'lucide-react-native';
import { getAmountDue, getPrice, isActiveBooking } from '../../utils/bookingDisplay';
import { formatLocalDate, getIndiaDay, parseDay } from '../../utils/date';
import { parsePrice, parseWhole } from '../../utils/input';
import { formatMoney } from '../../utils/money';
import { getMyShopId } from '../../utils/shop';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Spacing } from '../../constants/Spacing';

const FILTER_LABELS: Record<string, string> = {
  today: 'Today',
  upcoming: 'Upcoming',
  history: 'History',
  custom: 'Custom',
};

const getToday = () => parseDay(getIndiaDay()) || new Date();

/** What the salon still has to take, or that it is paid. */
const getPriceLabel = (item: any) => {
  if (!(getPrice(item) > 0)) return null;
  if (item.type === 'walk-in' || item.type === 'blocked' || !isActiveBooking(item)) {
    return { text: formatMoney(getPrice(item)), paid: item.status === 'completed' };
  }
  const due = getAmountDue(item);
  if (!(due > 0)) return { text: 'Paid with credit', paid: true };
  const online = (item.paymentMethod || '').toUpperCase() === 'ONLINE' || Boolean(item.razorpayPaymentId);
  return online
    ? { text: 'Paid online', paid: true }
    : { text: `Collect ${formatMoney(due)}`, paid: false };
};

export default function ShopScheduleScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { news } = useNotifications();
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const shopId = getMyShopId(user);

  const [bookings, setBookings] = useState<any[]>([]);
  // null until they are loaded.
  const [barbers, setBarbers] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeFilter, setActiveFilter] = useState(filter === 'upcoming' ? filter : 'today');
  const [startDate, setStartDate] = useState(getToday);
  const [endDate, setEndDate] = useState(getToday);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [blockDate, setBlockDate] = useState(() => getIndiaDay());
  const [blockTime, setBlockTime] = useState('');
  const [showBlockPicker, setShowBlockPicker] = useState(false);
  const [blockDuration, setBlockDuration] = useState('30');
  const [blockPrice, setBlockPrice] = useState('');
  const [blockType, setBlockType] = useState<'walk-in'|'blocked'>('walk-in');
  const [selectedBarberId, setSelectedBarberId] = useState('');
  const [blockNotes, setBlockNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Shown inside the window: a toast would be hidden behind it.
  const [slotError, setSlotError] = useState('');

  const [showPinModal, setShowPinModal] = useState(false);
  const [checkInBookingId, setCheckInBookingId] = useState<string | null>(null);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  // The booking the PIN window is open for, so a late reply lands in the right place.
  const pinFor = useRef<string | null>(null);

  const todayStr = getIndiaDay();

  // Counts the requests, so a slow answer never replaces a newer one.
  const latest = useRef(0);

  const fetchSchedule = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const request = ++latest.current;

    try {
      const params = new URLSearchParams();
      const today = getIndiaDay();

      if (activeFilter === 'today') {
        params.append('date', today);
      } else if (activeFilter === 'upcoming') {
        params.append('startDate', today);
      } else if (activeFilter === 'history') {
        params.append('startDate', getIndiaDay(-30));
        params.append('endDate', today);
      } else if (activeFilter === 'custom') {
        params.append('startDate', formatLocalDate(startDate));
        params.append('endDate', formatLocalDate(endDate));
      }

      const res = await api.get(`/bookings/shop/${shopId}?${params.toString()}`);
      if (request !== latest.current) return;
      setBookings(res.data || []);
      setHasMore(res.headers?.['x-has-more'] === 'true');
      setFailed(false);
    } catch (e) {
      console.log(e);
      if (request === latest.current) setFailed(true);
    }
    if (request === latest.current) {
      setLoading(false);
      setRefreshing(false);
    }
  }, [shopId, activeFilter, startDate, endDate]);

  const fetchBarbers = useCallback(async () => {
    if (!shopId) return;
    try {
      const res = await api.get(`/shops/${shopId}`);
      const team: any[] = res.data.barbers || [];
      setBarbers(team);
      setSelectedBarberId((current) =>
        team.some((b) => b._id === current) ? current : team[0]?._id || '',
      );
    } catch (e) {
      console.log(e);
    }
  }, [shopId]);

  // Always the schedule of the filter on screen, also for a change that
  // answers after the filter was switched.
  const reload = useRef(fetchSchedule);
  useEffect(() => {
    reload.current = fetchSchedule;
  }, [fetchSchedule]);

  // A notification about a booking arrived while the schedule is open.
  const seenNews = useRef(news);
  useEffect(() => {
    if (seenNews.current === news) return;
    seenNews.current = news;
    reload.current();
  }, [news]);

  useFocusEffect(
    useCallback(() => {
      fetchSchedule();
      const watch = AppState.addEventListener('change', (state) => {
        if (state === 'active') fetchSchedule();
      });
      return () => watch.remove();
    }, [fetchSchedule]),
  );

  useFocusEffect(
    useCallback(() => {
      fetchBarbers();
    }, [fetchBarbers]),
  );

  const startOver = () => {
    setBookings([]);
    setHasMore(false);
    setFailed(false);
    setLoading(true);
  };

  const chooseFilter = (next: string) => {
    if (next === activeFilter) return;
    startOver();
    setActiveFilter(next);
    setShowStartPicker(false);
    setShowEndPicker(false);
  };

  const chooseDates = (start: Date, end: Date) => {
    if (
      formatLocalDate(start) === formatLocalDate(startDate) &&
      formatLocalDate(end) === formatLocalDate(endDate)
    ) return;
    startOver();
    setStartDate(start);
    setEndDate(end);
  };

  const handleCreateBlock = async () => {
      const duration = parseWhole(blockDuration);
      if (!blockTime || !(duration > 0)) {
          setSlotError("Enter a time and a duration in minutes");
          return;
      }
      if (barbers && !barbers.length) {
          setSlotError("Add a barber first");
          return;
      }
      const price = blockType === 'walk-in' ? parsePrice(blockPrice) : 0;
      if (Number.isNaN(price)) {
          setSlotError("Enter the price of the visit");
          return;
      }
      if (submitting) return;

      setSlotError('');
      setSubmitting(true);
      try {
          await api.post('/bookings', {
              shopId: shopId,
              barberId: selectedBarberId,
              date: blockDate,
              startTime: blockTime,
              totalDuration: duration,
              type: blockType,
              serviceNames: [blockType === 'walk-in' ? 'Walk-in Customer' : 'Blocked Slot'],
              totalPrice: price,
              notes: blockNotes
          });
          showToast("Slot added successfully", "success");
          setShowModal(false);
          reload.current();
          setBlockTime('');
          setBlockNotes('');
          setBlockPrice('');
      } catch (e: any) {
          setSlotError(e.response?.data?.message || "Failed to create slot");
      } finally {
          setSubmitting(false);
      }
  };

  const handleStatusUpdate = async (bookingId: string, newStatus: string, pin?: string, seen?: any) => {
      try {
          const payload: any = { status: newStatus };
          if (pin) payload.bookingKey = pin;
          // The customer may change the time while the salon is looking.
          if (seen) Object.assign(payload, { date: seen.date, startTime: seen.startTime });

          const res = await api.patch(`/bookings/${bookingId}/status`, payload);
          reload.current();
          const credit = Number(res.data?.walletCreditIssued) || 0;
          showToast(
              newStatus === 'cancelled' && credit > 0
                  ? `Cancelled. ${formatMoney(credit)} went back to the customer's account credit.`
                  : `Status updated to ${newStatus}`,
              "success",
          );

          if (pinFor.current === bookingId) closePin();
      } catch (e: any) {
          const message = e.response?.data?.message || "Failed to update status";
          // A toast would be hidden behind the PIN window.
          if (pinFor.current === bookingId) setPinError(message);
          else showToast(message, "error");
          // The booking may have changed on another phone.
          if (e.response) reload.current();
      }
  };

  const confirmStatusUpdate = (bookingId: string, newStatus: string, question?: string) => {
      const destructive = ['cancelled', 'no-show', 'completed'].includes(newStatus);
      const labels: Record<string, string> = {
          upcoming: 'approve',
          cancelled: 'cancel',
          'no-show': 'mark as no-show',
          completed: 'mark as completed',
      };

      const run = () => handleStatusUpdate(bookingId, newStatus);
      if (!destructive) {
          run();
          return;
      }

      Alert.alert(
          'Confirm action',
          question || `Are you sure you want to ${labels[newStatus] || newStatus} this booking?`,
          [
              { text: 'No', style: 'cancel' },
              { text: 'Yes', onPress: run },
          ],
      );
  };

  const promptCheckIn = (booking: any) => {
      // Only app bookings come with a PIN.
      if (booking.type === 'walk-in') {
          handleStatusUpdate(booking._id, 'checked-in');
          return;
      }
      pinFor.current = booking._id;
      setCheckInBookingId(booking._id);
      setEnteredPin('');
      setPinError('');
      setShowPinModal(true);
  };

  const closePin = () => {
      pinFor.current = null;
      setShowPinModal(false);
      setCheckInBookingId(null);
      setEnteredPin('');
      setPinError('');
  };

  const submitPin = () => {
      if (!checkInBookingId) return;
      if (enteredPin.length < 4) {
          setPinError("Enter the customer's PIN");
          return;
      }
      handleStatusUpdate(checkInBookingId, 'checked-in', enteredPin);
  };

  const openAddSlot = () => {
      setBlockDate(getIndiaDay());
      setShowBlockPicker(false);
      setSlotError('');
      setShowModal(true);
  };

  const tomorrowStr = getIndiaDay(1);
  const otherDate = blockDate !== todayStr && blockDate !== tomorrowStr;

  const groupBookingsByDate = (items: any[]) => {
      const grouped: any = {};
      items.forEach(b => {
          if (!grouped[b.date]) grouped[b.date] = [];
          grouped[b.date].push(b);
      });

      return Object.keys(grouped).sort().map(date => ({
          title: date === todayStr ? 'Today' : date,
          data: grouped[date]
      }));
  };

  const getStatusBadge = (item: any) => {
    if (item.status === 'cancelled') return { label: 'Cancelled', tone: 'danger' as const };
    if (item.type === 'blocked') return { label: 'Blocked', tone: 'danger' as const };
    if (item.type === 'walk-in' && item.status === 'upcoming') return { label: 'Walk-in', tone: 'warning' as const };
    if (item.status === 'checked-in') return { label: 'Checked in', tone: 'success' as const };
    if (item.status === 'completed') return { label: 'Completed', tone: 'success' as const };
    if (item.status === 'no-show') return { label: 'No show', tone: 'danger' as const };
    if (item.status === 'pending') return { label: 'Pending', tone: 'warning' as const };
    if (item.status === 'upcoming') return { label: 'Confirmed', tone: 'info' as const };
    return { label: item.status, tone: 'neutral' as const };
  };

  const renderSectionHeader = ({ section: { title } }: any) => (
      <View style={styles.sectionHeader}>
          <Text style={[styles.sectionHeaderText, { color: colors.text }]}>{title}</Text>
      </View>
  );

  const renderBooking = ({ item, index }: { item: any, index: number }) => {
    const status = getStatusBadge(item);
    const price = getPriceLabel(item);

    return (
      <FadeInView delay={Math.min(index, 8) * 50}>
        <OwnerCard
          style={{
            ...styles.bookingCard,
            ...(item.type === 'blocked' ? { borderColor: colors.statusDangerBorder } : {}),
          }}
        >
          <View style={styles.bookingTop}>
            <View style={[styles.timePill, { backgroundColor: colors.surfaceSoft }]}>
              <Clock size={14} color={colors.tint} />
              <Text style={[styles.timeText, { color: colors.text }]}>{item.startTime}</Text>
            </View>
            <OwnerStatusBadge label={status.label} tone={status.tone} />
            {price ? (
              <View style={[styles.pricePill, { backgroundColor: price.paid ? colors.statusSuccessSoft : colors.surfaceStrong }]}>
                <Text style={[styles.priceText, { color: price.paid ? colors.statusSuccess : colors.text }]}>
                  {price.text}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.customerName, { color: colors.text }]}>
            {item.userId?.name || (item.type === 'blocked' ? 'Blocked Slot' : 'Guest Customer')}
          </Text>

          {item.userId?.phone ? (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${item.userId.phone}`).catch(() => showToast('Could not start the call', 'error'))}
              style={styles.phoneRow}
            >
              <Phone size={13} color={colors.tint} />
              <Text style={[styles.phoneText, { color: colors.tint }]}>{item.userId.phone}</Text>
            </TouchableOpacity>
          ) : null}

          {item.notes ? (
            <Text style={[styles.notes, { color: colors.textMuted }]}>{item.notes}</Text>
          ) : null}

          <View style={styles.barberRow}>
            <User size={13} color={colors.textMuted} />
            <Text style={[styles.barberName, { color: colors.textMuted }]}>
              {item.barberId?.name}
            </Text>
          </View>

          <View style={styles.servicesList}>
            {(item.serviceNames || []).map((svc: string, idx: number) => (
              <Text key={idx} style={[styles.serviceItem, { color: colors.text }]}>
                {svc}
              </Text>
            ))}
          </View>

          {item.status === 'pending' ? (
            <View style={styles.actionsRow}>
              <OwnerActionButton
                label="Approve"
                tone="success"
                icon={<Check size={14} color={colors.white} />}
                onPress={() => handleStatusUpdate(item._id, 'upcoming', undefined, item)}
              />
              <OwnerActionButton
                label="Reject"
                tone="danger"
                icon={<X size={14} color={colors.white} />}
                onPress={() => confirmStatusUpdate(item._id, 'cancelled')}
              />
            </View>
          ) : null}

          {item.status === 'upcoming' ? (
            <View style={styles.actionsRow}>
              <OwnerActionButton
                label="Check in"
                tone="success"
                icon={<Check size={14} color={colors.white} />}
                onPress={() => promptCheckIn(item)}
              />
              <OwnerActionButton
                label="No show"
                tone="neutral"
                icon={<X size={14} color={colors.text} />}
                onPress={() => confirmStatusUpdate(item._id, 'no-show')}
              />
            </View>
          ) : null}

          {item.status === 'upcoming' ? (
            <TouchableOpacity
              style={styles.cancelLink}
              accessibilityRole="button"
              onPress={() => confirmStatusUpdate(
                item._id,
                'cancelled',
                item.type === 'walk-in'
                  ? 'Cancel this walk-in?'
                  : 'Cancel this booking? This cannot be undone.',
              )}
            >
              <Text style={{ color: colors.statusDanger, fontWeight: '600' }}>Cancel booking</Text>
            </TouchableOpacity>
          ) : null}

          {item.status === 'blocked' ? (
            <View style={styles.actionsRow}>
              <OwnerActionButton
                label="Remove block"
                tone="neutral"
                icon={<X size={14} color={colors.text} />}
                onPress={() => confirmStatusUpdate(item._id, 'cancelled', 'Open this time for bookings again?')}
              />
            </View>
          ) : null}

          {item.status === 'checked-in' ? (
            <View style={styles.actionsRow}>
              <OwnerActionButton
                label="Complete"
                tone="primary"
                icon={<Check size={14} color={colors.buttonText} />}
                onPress={() => confirmStatusUpdate(item._id, 'completed')}
              />
              <OwnerActionButton
                label="No show"
                tone="neutral"
                icon={<X size={14} color={colors.text} />}
                onPress={() => confirmStatusUpdate(item._id, 'no-show')}
              />
            </View>
          ) : null}
        </OwnerCard>
      </FadeInView>
    );
  };

  return (
    <OwnerScreen>
      <OwnerScreenHeader
        title="Schedule"
        subtitle="Manage appointments"
        onBack={() => router.back()}
        right={
          <TouchableOpacity
            onPress={openAddSlot}
            accessibilityLabel="Add walk-in or block time"
            style={[styles.addButton, { backgroundColor: colors.buttonBackground }]}
          >
            <Plus size={18} color={colors.buttonText} />
          </TouchableOpacity>
        }
      />

      <View style={styles.filtersWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersRow}
        >
          {['today', 'upcoming', 'history', 'custom'].map(filter => (
            <OwnerFilterChip
              key={filter}
              label={FILTER_LABELS[filter]}
              active={activeFilter === filter}
              onPress={() => chooseFilter(filter)}
            />
          ))}
        </ScrollView>

        {activeFilter === 'custom' ? (
          <View style={styles.customDates}>
            <TouchableOpacity
              onPress={() => { setShowEndPicker(false); setShowStartPicker((open) => !open); }}
              style={[styles.dateInput, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <CalendarIcon size={14} color={colors.textMuted} />
              <Text style={{ color: colors.text }}>{formatLocalDate(startDate)}</Text>
            </TouchableOpacity>
            <Text style={{ color: colors.textMuted }}>to</Text>
            <TouchableOpacity
              onPress={() => { setShowStartPicker(false); setShowEndPicker((open) => !open); }}
              style={[styles.dateInput, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <CalendarIcon size={14} color={colors.textMuted} />
              <Text style={{ color: colors.text }}>{formatLocalDate(endDate)}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {showStartPicker ? (
        <DateTimePicker
            value={startDate}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
                setShowStartPicker(Platform.OS === 'ios');
                if (selectedDate) chooseDates(selectedDate, selectedDate > endDate ? selectedDate : endDate);
            }}
        />
      ) : null}

      {showEndPicker ? (
        <DateTimePicker
            value={endDate}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
                setShowEndPicker(Platform.OS === 'ios');
                if (selectedDate) chooseDates(selectedDate < startDate ? selectedDate : startDate, selectedDate);
            }}
        />
      ) : null}

      {hasMore ? (
        <Text style={[styles.moreNote, { color: colors.textMuted }]}>Showing the latest visits only</Text>
      ) : null}
      {failed && bookings.length ? (
        <TouchableOpacity style={styles.stale} onPress={fetchSchedule} accessibilityRole="button">
          <Text style={{ color: colors.statusWarning, fontWeight: '600' }}>Could not refresh. Tap to try again.</Text>
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={colors.tint} />
      ) : failed && !bookings.length ? (
        <OwnerFailed
          title="The schedule did not load"
          onRetry={() => { startOver(); fetchSchedule(); }}
        />
      ) : (
        <SectionList
          sections={groupBookingsByDate(bookings)}
          keyExtractor={(item: any) => item._id}
          renderItem={renderBooking}
          renderSectionHeader={renderSectionHeader}
          contentContainerStyle={[
            ownerStyles.screenPadding,
            { paddingTop: 0, paddingBottom: 110 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchSchedule(); }}
              tintColor={colors.tint}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Clock size={44} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No bookings for this period.
              </Text>
            </View>
          }
          stickySectionHeadersEnabled={false}
        />
      )}

      <Modal visible={showPinModal} transparent animationType="fade" onRequestClose={closePin}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}
          >
            <View style={styles.modalBg}>
                <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>Verify booking</Text>
                    {pinError ? (
                        <Text style={[styles.pinError, { color: colors.statusDanger }]}>{pinError}</Text>
                    ) : (
                        <Text style={[styles.modalHint, { color: colors.textMuted }]}>
                          Ask the customer for the PIN on their ticket.
                        </Text>
                    )}

                    <TextInput
                      style={[
                        styles.pinInput,
                        {
                          backgroundColor: colors.surfaceSoft,
                          color: colors.text,
                          borderColor: pinError ? colors.statusDanger : colors.border,
                        },
                      ]}
                      value={enteredPin}
                      onChangeText={(t) => { setEnteredPin(t); setPinError(''); }}
                      placeholder="PIN"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      maxLength={6}
                    />

                    <View style={styles.modalActions}>
                        <OwnerActionButton
                          label="Cancel"
                          tone="neutral"
                          onPress={closePin}
                        />
                        <OwnerActionButton
                          label="Verify"
                          tone="primary"
                          onPress={submitPin}
                        />
                    </View>
                </View>
            </View>
          </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalBg}
          >
              <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
                  <View style={styles.modalHeader}>
                      <Text style={[styles.modalTitle, { color: colors.text }]}>Add slot</Text>
                      <TouchableOpacity onPress={() => setShowModal(false)}>
                          <Text style={{ color: colors.textMuted, fontWeight: '700' }}>Close</Text>
                      </TouchableOpacity>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <View style={[styles.segmentContainer, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}>
                      <TouchableOpacity
                        style={[styles.segmentBtn, blockType === 'walk-in' && { backgroundColor: colors.tint }]}
                        onPress={() => setBlockType('walk-in')}
                      >
                          <Text style={[styles.segmentText, { color: colors.textMuted }, blockType === 'walk-in' && { color: colors.actionPrimaryText, fontWeight: '700' }]}>Walk-in</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.segmentBtn, blockType === 'blocked' && { backgroundColor: colors.tint }]}
                        onPress={() => setBlockType('blocked')}
                      >
                          <Text style={[styles.segmentText, { color: colors.textMuted }, blockType === 'blocked' && { color: colors.actionPrimaryText, fontWeight: '700' }]}>Block time</Text>
                      </TouchableOpacity>
                  </View>

                  <Text style={[styles.label, { color: colors.textMuted }]}>Date</Text>
                  <View style={styles.chipRow}>
                      {[
                        { label: 'Today', active: blockDate === todayStr, onPress: () => setBlockDate(todayStr) },
                        { label: 'Tomorrow', active: blockDate === tomorrowStr, onPress: () => setBlockDate(tomorrowStr) },
                        { label: otherDate ? blockDate : 'Other date', active: otherDate, onPress: () => setShowBlockPicker(true) },
                      ].map((chip, i) => (
                          <TouchableOpacity
                            key={i}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: chip.active ? colors.tint : colors.surfaceSoft,
                                borderColor: chip.active ? colors.tint : colors.border,
                              },
                            ]}
                            onPress={chip.onPress}
                          >
                              <Text style={{ color: chip.active ? colors.actionPrimaryText : colors.textMuted, fontWeight: '600' }}>
                                {chip.label}
                              </Text>
                          </TouchableOpacity>
                      ))}
                  </View>
                  {showBlockPicker ? (
                    <DateTimePicker
                      value={new Date(`${blockDate}T12:00:00`)}
                      mode="date"
                      display="default"
                      onChange={(event, picked) => {
                          setShowBlockPicker(Platform.OS === 'ios');
                          if (event.type !== 'dismissed' && picked) setBlockDate(formatLocalDate(picked));
                      }}
                    />
                  ) : null}

                  <View style={styles.formRow}>
                      <View style={styles.formField}>
                         <Text style={[styles.label, { color: colors.textMuted }]}>Time (HH:mm)</Text>
                         <TextInput
                            style={[styles.input, { backgroundColor: colors.surfaceSoft, color: colors.text, borderColor: colors.border }]}
                            value={blockTime}
                            onChangeText={setBlockTime}
                            placeholder="14:30"
                            placeholderTextColor={colors.textMuted}
                         />
                      </View>
                      <View style={styles.formField}>
                         <Text style={[styles.label, { color: colors.textMuted }]}>Duration (min)</Text>
                         <TextInput
                            style={[styles.input, { backgroundColor: colors.surfaceSoft, color: colors.text, borderColor: colors.border }]}
                            value={blockDuration}
                            onChangeText={setBlockDuration}
                            keyboardType="numeric"
                         />
                      </View>
                  </View>

                  {blockType === 'walk-in' ? (
                    <>
                      <Text style={[styles.label, { color: colors.textMuted }]}>Price (₹)</Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: colors.surfaceSoft, color: colors.text, borderColor: colors.border }]}
                        value={blockPrice}
                        onChangeText={setBlockPrice}
                        placeholder="250"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                      />
                    </>
                  ) : null}

                  <Text style={[styles.label, { color: colors.textMuted }]}>Assign barber</Text>
                  <View style={styles.chipRow}>
                      {barbers && !barbers.length ? (
                          <Text style={{ color: colors.textMuted }}>No barbers yet. Add one on the dashboard first.</Text>
                      ) : null}
                      {(barbers || []).map((b: any) => (
                          <TouchableOpacity
                            key={b._id}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: selectedBarberId === b._id ? colors.tint : colors.surfaceSoft,
                                borderColor: selectedBarberId === b._id ? colors.tint : colors.border,
                              },
                            ]}
                            onPress={() => setSelectedBarberId(b._id)}
                          >
                              <Text style={{ color: selectedBarberId === b._id ? colors.actionPrimaryText : colors.textMuted, fontWeight: '600' }}>
                                {b.name}
                              </Text>
                          </TouchableOpacity>
                      ))}
                  </View>

                  <Text style={[styles.label, { color: colors.textMuted }]}>Notes / customer name</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surfaceSoft, color: colors.text, borderColor: colors.border }]}
                    value={blockNotes}
                    onChangeText={setBlockNotes}
                    placeholder="Reason or name"
                    placeholderTextColor={colors.textMuted}
                  />

                  {slotError ? (
                    <Text style={[styles.slotError, { color: colors.statusDanger }]}>{slotError}</Text>
                  ) : null}

                  <View style={[styles.modalActions, { marginTop: 20 }]}>
                      <OwnerActionButton label="Cancel" tone="neutral" onPress={() => setShowModal(false)} />
                      <OwnerActionButton
                        label={submitting ? 'Saving…' : 'Create'}
                        tone="primary"
                        onPress={handleCreateBlock}
                      />
                  </View>
                  </ScrollView>
              </View>
          </KeyboardAvoidingView>
      </Modal>

    </OwnerScreen>
  );
}

const styles = StyleSheet.create({
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersWrap: {
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    gap: Spacing.md,
  },
  filtersRow: {
    gap: Spacing.sm,
    paddingRight: Spacing.xl,
  },
  customDates: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dateInput: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Spacing.round.md,
    borderWidth: 1,
  },
  sectionHeader: {
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  sectionHeaderText: {
    fontSize: 16,
    fontWeight: '700',
  },
  bookingCard: {
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  bookingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Spacing.round.full,
  },
  timeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  pricePill: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Spacing.round.sm,
  },
  priceText: {
    fontSize: 12,
    fontWeight: '700',
  },
  customerName: {
    fontSize: 16,
    fontWeight: '700',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  phoneText: {
    fontSize: 13,
    fontWeight: '600',
  },
  notes: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  barberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  barberName: {
    fontSize: 12,
    fontWeight: '600',
  },
  servicesList: {
    gap: 2,
    marginTop: 2,
  },
  serviceItem: {
    fontSize: 13,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  cancelLink: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  slotError: {
    marginTop: Spacing.lg,
    fontWeight: '700',
  },
  moreNote: {
    fontSize: 13,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  stale: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 80,
    gap: Spacing.md,
  },
  emptyText: {
    fontSize: 14,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  modalCard: {
    padding: Spacing.xl,
    borderRadius: Spacing.round.lg,
    maxHeight: '82%',
    width: '100%',
    maxWidth: 420,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  modalHint: {
    marginBottom: Spacing.lg,
    lineHeight: 20,
  },
  pinError: {
    marginBottom: Spacing.lg,
    fontWeight: '700',
  },
  pinInput: {
    padding: Spacing.lg,
    borderRadius: Spacing.round.md,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  label: {
    fontSize: 12,
    marginBottom: 6,
    fontWeight: '600',
  },
  input: {
    padding: 12,
    borderRadius: Spacing.round.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: Spacing.round.md,
    padding: 4,
    marginBottom: Spacing.lg,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: Spacing.round.sm,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
  },
  formRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  formField: {
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Spacing.round.full,
    borderWidth: 1,
  },
});
