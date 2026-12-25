import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, BackHandler, Linking } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useBooking } from '../../context/BookingContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext'; 
import { SlideInView } from '../../components/AnimatedViews'; 
import { BookingDayRow } from '../../components/BookingDayRow';
import { BookingTimeGrid } from '../../components/BookingTimeGrid';
import { RemoteImage } from '../../components/RemoteImage';
import { ShopDetailTabSkeleton } from '../../components/ShopDetailSkeleton';
import { AppSwitch, Empty, Failed, Group, Header, InfoRow, Row, Section, Segments } from '../../components/ui/Kit';
import { BarberChips } from '../../components/booking/BarberChips';
import { ComboCard, ServiceRow } from '../../components/booking/MenuItem';
import { PayOption } from '../../components/booking/PayOption';
import { PhotoGrid } from '../../components/booking/PhotoGrid';
import { ReviewRow } from '../../components/booking/ReviewRow';
import { SalonCover } from '../../components/booking/SalonCover';
import { EarliestTime, TimeNote, TimesLoading } from '../../components/booking/TimeStates';
import api, { getShopReviews } from '../../services/api';
import { openRazorpayCheckout } from '../../services/razorpay';
import { checkPayment, createBookingPaymentOrder, PaymentOutcome } from '../../services/payments';
import {
  clearPendingPayment,
  getPendingPayment,
  PendingPayment,
  savePendingPayment,
  setCheckoutOpen,
} from '../../services/pendingPayment';
import { toggleFavoriteShop } from '../../services/favorites';
import { Banknote, CreditCard, Image as ImageIcon, MessageSquare, Package, Scissors, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { indiaToday, listDays } from '../../utils/date';
import { formatBookingDay } from '../../utils/bookingDisplay';
import { formatMoney } from '../../utils/money';
import { isTimeStillOpen } from '../../utils/shop';
import { getBookingId } from '../../utils/ticket';
import { matchRebookServices, parseRebookParam } from '../../utils/rebook';
import { getStableImageKey, peekShopCover, rememberShopCover } from '../../utils/shopImageCache';

const NOT_CONFIRMED = 'We are confirming your payment. Please do not pay again. Check Bookings in a minute: money you paid becomes a booking or account credit.';

const roundMoney = (n: number) => Math.round(n * 100) / 100;

const bookedText = (booking: any, detail = '') =>
  (booking?.status === 'pending' ? 'Request sent to the salon' : 'Booking confirmed') + detail;

const TABS = [
  { key: 'services', label: 'Services' },
  { key: 'combos', label: 'Combos' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'gallery', label: 'Gallery' },
] as const;


export default function ShopDetailsScreen() {
  const params = useLocalSearchParams();
  const { id, name, address, rating, reviewCount, rebook } = params;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const { user, login, token, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();
  
  const bookingContext = useBooking();
  const fetchBookings = bookingContext ? bookingContext.fetchBookings : null;

  const cachedCover = peekShopCover(id as string);

  // Optimistically initialize shop with passed params if available (incl. cover for instant image)
  const [shop, setShop] = useState<any>(name ? {
    _id: id,
    name,
    address,
    rating: Number(rating) || 0,
    reviewCount: Number(reviewCount) || 0,
    ...(cachedCover ? { image: cachedCover } : {}),
  } : cachedCover ? { _id: id, image: cachedCover } : null);

  const [barbers, setBarbers] = useState<any[]>([]); 
  const [reviews, setReviews] = useState<any[]>([]);
  const [reviewsFailed, setReviewsFailed] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [config, setConfig] = useState({ userDiscountRate: 0, onlinePaymentsEnabled: false, razorpayKeyId: null as string | null });

  // --- WIZARD STATE ---
  const [step, setStep] = useState(1); 
  const [selectedServices, setSelectedServices] = useState<any[]>([]); 
  const [selectedBarberId, setSelectedBarberId] = useState<string>('any'); 
  const [pickedDay, setPickedDay] = useState(() => indiaToday(Date.now()));
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online'>('cash');
  const [bookingType, setBookingType] = useState<'earliest' | 'schedule'>('earliest'); 

  // TABS
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['key']>('services');

  // GALLERY STATE
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsFailed, setSlotsFailed] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [cashLimits, setCashLimits] = useState({ limit: 5, used: 0, remaining: 5 });
  const [cashLimitsError, setCashLimitsError] = useState(false);
  const [useWalletCredit, setUseWalletCredit] = useState(true);
  // Stays above the button, because a toast is gone too soon for news about money.
  const [payNotice, setPayNotice] = useState<string | null>(null);

  const userId = user?._id;

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Midnight can pass while the page is open.
  const today = indiaToday(currentTime.getTime());
  const selectedDay = pickedDay < today ? today : pickedDay;

  const isSlotValid = useCallback(
    (time: string) => !shop || isTimeStillOpen(shop, selectedDay, time, currentTime.getTime()),
    [shop, selectedDay, currentTime],
  );

  // Android back goes one step back instead of leaving the booking.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (viewingImage) {
          setViewingImage(null);
          return true;
        }
        if (step > 1) {
          setStep(step - 1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, viewingImage]),
  );

  useEffect(() => {
    fetchShopDetails();
    fetchConfig();
  }, [id]);

  const fetchConfig = async () => {
     try {
         const res = await api.get('/shops/config');
         if(res.data) setConfig(res.data);
     } catch(e) {
         if (__DEV__) console.log('Config fetch error', e);
     }
  };

  useEffect(() => {
    if (step === 2) {
        fetchSlots();
    }
  }, [step, selectedDay, selectedBarberId]);

  useEffect(() => {
    setBookingType('earliest');
  }, [id]);

  useEffect(() => {
    if (shop?.blockCustomBookings) {
      setBookingType('earliest');
    }
  }, [shop?.blockCustomBookings, id]);

  useEffect(() => {
    if (step === 3 && user) {
      setCashLimitsError(false);
      api.get(`/bookings/limits?date=${selectedDay}`).then((res) => {
        setCashLimits(res.data);
      }).catch(() => {
        setCashLimitsError(true);
      });
    }
  }, [step, user, selectedDay]);

  useEffect(() => {
    // A salon may have cancelled a visit since, which changes the credit. During an
    // unfinished payment the server keeps its credit aside, so the balance looks too low.
    if (step !== 3 || !userId) return;
    getPendingPayment(userId).then((pending) => {
      if (!pending) refreshUser();
    });
  }, [step, userId, refreshUser]);

  useEffect(() => {
    if (step === 3 && cashLimits.remaining <= 0 && !cashLimitsError && config.onlinePaymentsEnabled) {
      setPaymentMethod('online');
    }
  }, [step, cashLimits.remaining, cashLimitsError, config.onlinePaymentsEnabled]);

  useEffect(() => {
    // "Earliest" follows the clock. A time the customer picked stays until it has passed.
    const next = bookingType === 'earliest'
      ? slots.find(isSlotValid) || null
      : selectedTime && isSlotValid(selectedTime) ? selectedTime : null;
    if (isSubmitting) return;
    if (next !== selectedTime) setSelectedTime(next);
    if (step !== 3) return;
    if (!next) {
      setStep(2);
      showToast("That time is no longer available. Please choose another.", "info");
    } else if (next !== selectedTime) {
      showToast(`The earliest time is now ${next}`, "info");
    }
  }, [slots, bookingType, isSlotValid, selectedTime, step, isSubmitting, showToast]);

  const fetchShopDetails = async () => {
    setDetailsLoading(true);
    setDetailsFailed(false);
    try {
      const res = await api.get(`/shops/${id}`);
      // Merge full details with existing partial state to avoid flicker
      setShop((prev: any) => {
        const next = { ...prev, ...res.data.shop };
        // Keep list cover URI when API only re-signs the same asset (avoids remount flash)
        if (prev?.image && next.image && getStableImageKey(prev.image) === getStableImageKey(next.image)) {
          next.image = prev.image;
        } else if (!next.image && prev?.image) {
          next.image = prev.image;
        }
        if (next.image) rememberShopCover(id as string, next.image);
        return next;
      });
      setBarbers(res.data.barbers);
      try {
        const reviewsRes = await getShopReviews(id as string);
        setReviews(reviewsRes.reviews);
        setReviewsFailed(false);
      } catch (err) {
        if (__DEV__) console.log('Reviews fetch error', err);
        setReviewsFailed(true);
        showToast("Could not load reviews", "error");
      }
    } catch (e) {
      if (__DEV__) console.log(e);
      setDetailsFailed(true);
    } finally {
      setDetailsLoading(false);
    }
  };

  // "Book again": preselect the past services once the current menu has loaded.
  const rebookAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    const names = parseRebookParam(rebook);
    const key = `${id}:${rebook}`;
    if (names.length === 0 || detailsLoading || !shop?.services) return;
    if (rebookAppliedRef.current === key) return;
    rebookAppliedRef.current = key;

    const { matched, missing } = matchRebookServices(shop, names);
    if (matched.length > 0) {
      setSelectedServices(prev => (prev.length > 0 ? prev : matched));
      if (matched.every(item => item.type === 'combo')) setActiveTab('combos');
    }
    if (missing > 0) {
      showToast(
        matched.length > 0
          ? "Some past services are no longer offered"
          : "Those services are no longer offered. Please choose again.",
        "info",
      );
    }
  }, [rebook, id, detailsLoading, shop, showToast]);

  const isFav = user?.favorites?.includes(id as string);

  const toggleFavorite = async () => {
    if (!user) return showToast("Please login to save shops", "error");
    try {
      const favorites = await toggleFavoriteShop(id as string);
      const updatedUser = { ...user, favorites };
      if (token) login(token, updatedUser);
    } catch (e) {
      if (__DEV__) console.log("Fav Error", e);
      showToast("Could not update favorites", "error");
    }
  };

  const calculateDuration = () => selectedServices.reduce((sum, s) => {
    const val = parseInt(s.duration, 10);
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const calculateTotal = () => selectedServices.reduce((sum, s) => {
    const val = parseFloat(s.price);
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const walletBalance = user?.walletBalance || 0;
  // Rounded to the paisa like on the server, so the button shows what is charged.
  const discount = Math.floor(Math.round(calculateTotal() * 100) * config.userDiscountRate / 100 + 0.5) / 100;
  const discountedTotal = roundMoney(calculateTotal() - discount);
  const walletCreditPreview = useWalletCredit
    ? Math.min(walletBalance, discountedTotal)
    : 0;
  const amountDuePreview = roundMoney(Math.max(0, discountedTotal - walletCreditPreview));
  const requiresPayment = amountDuePreview > 0;
  const cashAllowed = cashLimitsError || cashLimits.remaining > 0;
  const canPay = !requiresPayment || cashAllowed || config.onlinePaymentsEnabled;
  const usesPrepaid = walletCreditPreview > 0 || (requiresPayment && paymentMethod === 'online');
  const serviceSummary = selectedServices.length === 1 ? selectedServices[0].name : `${selectedServices.length} services`;

  const slotsSeq = useRef(0);
  const fetchSlots = async () => {
    const seq = ++slotsSeq.current;
    setLoadingSlots(true);
    setSlotsFailed(false);
    setSlots([]);
    try {
        const duration = calculateDuration();
        const bId = selectedBarberId; 
        const res = await api.post('/shops/slots', {
            shopId: id,
            barberId: bId,
            date: selectedDay,
            duration: duration
        });
        if (seq !== slotsSeq.current) return;
        setSlots(res.data);
        // Coming back from the review keeps the picked time if it is still free.
        setSelectedTime(prev => (prev && res.data.includes(prev) ? prev : null));
    } catch (e) {
        if (seq !== slotsSeq.current) return;
        if (__DEV__) console.log("Fetch Slots Error:", e);
        setSelectedTime(null);
        setSlotsFailed(true);
    } finally {
        if (seq === slotsSeq.current) setLoadingSlots(false);
    }
  };

  const toggleService = (item: any, isCombo = false) => {
    const exists = selectedServices.find(s => s.name === item.name && s._id === item._id);
    if (exists) {
        setSelectedServices(prev => prev.filter(s => s._id !== item._id));
    } else {
        const newItem = { ...item, type: isCombo ? 'combo' : 'service' };
        setSelectedServices(prev => [...prev, newItem]);
    }
  };

  const getServiceNamesFromIds = (ids: string[]) => {
      if (!shop?.services || !ids) return '';
      return ids.map(id => shop.services.find((s:any) => s._id === id)?.name).filter(Boolean).join(', ');
  };

  const getServiceObjectsFromIds = (ids: string[]) => {
      if (!shop?.services || !ids) return [];
      return ids.map(id => shop.services.find((s:any) => s._id === id)).filter(Boolean);
  };

  const showBooking = (bookingId: string | null) => {
    if (fetchBookings) fetchBookings();
    if (bookingId) {
      router.replace({ pathname: "/salon/success", params: { bookingId } } as any);
      return;
    }
    const homeRoute =
      user?.role === 'owner'
        ? '/(tabs)/dashboard'
        : user?.role === 'admin'
          ? '/admin/(tabs)'
          : '/(tabs)/bookings';
    router.replace(homeRoute as any);
  };

  /** Tells the person how a payment ended. False if nothing was paid. */
  const finishPayment = async (pending: PendingPayment, outcome: PaymentOutcome, paidText: string) => {
    if (outcome.state === 'unpaid') {
      setPayNotice(null);
      return false;
    }
    if (outcome.state === 'unknown') {
      setPayNotice(NOT_CONFIRMED);
      return true;
    }
    await clearPendingPayment(user!._id, pending.paymentOrderId);
    await refreshUser();
    if (outcome.state === 'returned') {
      setPayNotice(outcome.message);
      setStep(2);
      showToast(outcome.message, 'info');
      return true;
    }
    setPayNotice(null);
    showToast(paidText, 'success');
    showBooking(outcome.bookingId);
    return true;
  };

  const handleBook = async () => {
    if (!user) return showToast("Please log in to book", "error");
    if (user.isFlagged) {
      return showToast("Your account is restricted from making bookings.", "error");
    }
    if (!selectedTime) return showToast("Please select a time slot", "error");
    if (selectedServices.length === 0) return showToast("Please select at least one service", "error");
    if (submitLockRef.current || isSubmitting) return;

    const serviceNames = selectedServices.map(s => {
        if (s.type === 'combo' && s.items && s.items.length > 0) {
            const itemNames = getServiceNamesFromIds(s.items);
            return `${s.name} (${itemNames})`;
        }
        return s.name;
    });

    const bookingPayload = {
        shopId: shop._id,
        barberId: selectedBarberId,
        serviceNames,
        totalPrice: calculateTotal(),
        totalDuration: calculateDuration(),
        date: selectedDay,
        startTime: selectedTime,
        bookingMode: bookingType === 'earliest' ? 'earliest' : 'schedule',
        applyWalletCredit: useWalletCredit && walletBalance > 0,
    };

    submitLockRef.current = true;
    setIsSubmitting(true);
    setCheckoutOpen(true);
    try {
        let confirmedBookingId: string | null = null;

        if (!requiresPayment) {
            if (config.onlinePaymentsEnabled && config.razorpayKeyId) {
                const orderResponse = await createBookingPaymentOrder(bookingPayload);
                if (!orderResponse.walletOnly) {
                    // The credit is set aside for this order now, so the balance would say 0.
                    if (token) login(token, { ...user, walletBalance: orderResponse.summary.walletCreditApplied || 0 });
                    await savePendingPayment(user._id, {
                      paymentOrderId: orderResponse.paymentOrder.id,
                      razorpayOrderId: orderResponse.checkout.orderId,
                      shopId: String(shop._id),
                      createdAt: Date.now(),
                    });
                    showToast("Your credit has changed. Please check the amount.", "info");
                    return;
                }
                confirmedBookingId = getBookingId(orderResponse.booking);
                await refreshUser();
                showToast(
                  bookedText(orderResponse.booking, orderResponse.summary.walletCreditApplied
                    ? ` — ${formatMoney(orderResponse.summary.walletCreditApplied)} account credit used`
                    : ''),
                  "success",
                );
            } else {
                const res = await api.post('/bookings', {
                    ...bookingPayload,
                    paymentMethod: 'CASH',
                });
                confirmedBookingId = getBookingId(res.data);
                await refreshUser();
                showToast(
                  bookedText(res.data, walletCreditPreview > 0
                    ? ` — ${formatMoney(walletCreditPreview)} account credit used`
                    : ''),
                  "success",
                );
            }
        } else if (paymentMethod === 'online') {
            if (!config.onlinePaymentsEnabled || !config.razorpayKeyId) {
                showToast("Online payments are not available right now", "error");
                return;
            }
            if (amountDuePreview > 0 && amountDuePreview < 1) {
                showToast("Less than ₹1 is left to pay. Turn off account credit or pay at the salon.", "info");
                return;
            }

            const earlier = await getPendingPayment(user._id);
            if (earlier) {
                const outcome = await checkPayment(earlier);
                if (await finishPayment(earlier, outcome, "Your earlier payment went through")) return;
            } else if (payNotice === NOT_CONFIRMED) {
                // It was settled while this page was open, so look before paying again.
                setPayNotice(null);
                await refreshUser();
                return;
            }

            const orderResponse = await createBookingPaymentOrder(bookingPayload);

            if (orderResponse.walletOnly) {
                confirmedBookingId = getBookingId(orderResponse.booking);
                await refreshUser();
                showToast(
                  bookedText(orderResponse.booking, orderResponse.summary.walletCreditApplied
                    ? ` — ${formatMoney(orderResponse.summary.walletCreditApplied)} account credit used`
                    : ''),
                  "success",
                );
            } else {
                const { paymentOrder, checkout, summary } = orderResponse;

                const pending: PendingPayment = {
                  paymentOrderId: paymentOrder.id,
                  razorpayOrderId: checkout.orderId,
                  shopId: String(shop._id),
                  createdAt: Date.now(),
                };
                await savePendingPayment(user._id, pending);

                try {
                    const result = await openRazorpayCheckout({
                        keyId: checkout.keyId || config.razorpayKeyId,
                        orderId: checkout.orderId,
                        amountPaise: checkout.amountPaise,
                        currency: checkout.currency,
                        referenceId: checkout.referenceId,
                        name: 'HairOne',
                        description: `${summary.shopName} · ${checkout.referenceId}`,
                        prefill: {
                            name: user?.name || undefined,
                            contact: user?.phone || undefined,
                            email: user?.email || undefined,
                        },
                    });
                    pending.razorpayPaymentId = result.razorpay_payment_id;
                    pending.razorpaySignature = result.razorpay_signature;
                    await savePendingPayment(user._id, pending);
                } catch (e) {
                    // Closed or failed. Money can still have moved, so ask below.
                    if (__DEV__) console.log("Checkout ended without a payment", e);
                }

                setPayNotice("Checking your payment. Please keep the app open.");
                const outcome = await checkPayment(pending, { maxAttempts: pending.razorpayPaymentId ? 4 : 2 });
                const paidOnline = formatMoney(summary.amountDue ?? summary.finalPrice);
                const settled = await finishPayment(pending, outcome, summary.walletCreditApplied
                  ? `Paid ${paidOnline} online and ${formatMoney(summary.walletCreditApplied)} from account credit`
                  : `Paid ${paidOnline} online`);
                if (!settled) showToast("Payment not completed. Nothing is booked yet.", "info");
                return;
            }
        } else {
            const res = await api.post('/bookings', {
                ...bookingPayload,
                paymentMethod: 'CASH',
            });
            confirmedBookingId = getBookingId(res.data);
            await refreshUser();
            showToast(
              bookedText(res.data, walletCreditPreview > 0
                ? ` — pay ${formatMoney(amountDuePreview)} at the salon (${formatMoney(walletCreditPreview)} credit used)`
                : ''),
              "success",
            );
        }

        showBooking(confirmedBookingId);
    } catch (e: any) {
        if (__DEV__) console.log("Booking Error:", e);
        showToast(
          e.response?.data?.message ||
            (e.response ? "Something went wrong. Please try again." : "Could not reach HairOne. Please check your internet and try again."),
          "error",
        );
    } finally {
        setCheckoutOpen(false);
        submitLockRef.current = false;
        setIsSubmitting(false);
    }
  };

  const openMap = () => {
    const lat = shop?.coordinates?.lat;
    const lng = shop?.coordinates?.lng;
    const query = lat && lng ? `${lat},${lng}` : shop?.address;
    if (!query) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`)
      .catch(() => showToast("Could not open the map", "error"));
  };

  const isPicked = (item: any) => selectedServices.some(s => s._id === item._id);

  const renderTab = () => {
    if (detailsLoading) return <ShopDetailTabSkeleton variant={activeTab} />;
    if (detailsFailed) return <Failed title="The salon did not load" onRetry={fetchShopDetails} />;

    if (activeTab === 'services') {
      const services = (shop?.services || []).filter((s: any) => s.isAvailable !== false);
      if (services.length === 0) {
        return <Empty icon={Scissors} title="No services yet" text="This salon has nothing to book right now. Please look again later." />;
      }
      return (
        <Group>
          {services.map((service: any) => (
            <ServiceRow
              key={service._id}
              service={service}
              discount={config.userDiscountRate}
              picked={isPicked(service)}
              onPress={() => toggleService(service)}
            />
          ))}
        </Group>
      );
    }

    if (activeTab === 'combos') {
      const combos = (shop?.combos || []).filter((c: any) => c.isAvailable !== false);
      if (combos.length === 0) {
        return <Empty icon={Package} title="No combos yet" text="You can pick several services instead." />;
      }
      return (
        <View style={styles.combos}>
          {combos.map((combo: any) => (
            <ComboCard
              key={combo._id}
              combo={combo}
              services={getServiceObjectsFromIds(combo.items)}
              discount={config.userDiscountRate}
              picked={isPicked(combo)}
              onPress={() => toggleService(combo, true)}
            />
          ))}
        </View>
      );
    }

    if (activeTab === 'reviews') {
      if (reviewsFailed) return <Failed title="The reviews did not load" onRetry={fetchShopDetails} />;
      if (reviews.length === 0) {
        return <Empty icon={MessageSquare} title="No reviews yet" text="Customers can leave one after their visit." />;
      }
      return (
        <Group>
          {reviews.map((review, index) => <ReviewRow key={review._id || index} review={review} />)}
        </Group>
      );
    }

    const photos: string[] = shop?.gallery || [];
    if (photos.length === 0) {
      return <Empty icon={ImageIcon} title="No photos yet" text="The salon has not added any photos." />;
    }
    return (
      <PhotoGrid>
        {photos.map((photo, index) => (
          <TouchableOpacity
            key={photo}
            style={styles.photo}
            onPress={() => setViewingImage(photo)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo ${index + 1} of ${photos.length}`}
          >
            <RemoteImage uri={photo} recyclingKey={photo} style={[styles.photo, { backgroundColor: colors.surfaceStrong }]} resizeMode="cover" />
          </TouchableOpacity>
        ))}
      </PhotoGrid>
    );
  };

  const renderTimes = () => {
    if (loadingSlots) return <TimesLoading />;
    if (slotsFailed) return <TimeNote text="The free times did not load." onRetry={fetchSlots} />;
    const freeTimes = slots.filter(isSlotValid);
    if (freeTimes.length === 0) {
      const canAskAnyone = selectedBarberId !== 'any' && barbers.length > 1;
      return <TimeNote text={`There is no free time on this day. Please try another day${canAskAnyone ? ' or anyone' : ''}.`} />;
    }
    if (bookingType === 'earliest') {
      return (
        <EarliestTime
          when={`${formatBookingDay(selectedDay)}, ${freeTimes[0]}`}
          note={shop?.blockCustomBookings
            ? 'This salon gives the earliest free time of the day.'
            : 'The earliest free time on this day'}
        />
      );
    }
    return <BookingTimeGrid times={freeTimes} selected={selectedTime} onSelect={setSelectedTime} />;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {step > 1 && (
        <View style={{ paddingTop: insets.top }}>
          <Header title={step === 2 ? 'Choose a time' : 'Review and pay'} onBack={() => setStep(step - 1)} />
        </View>
      )}

      {/* --- STEP 1: SELECT SERVICES --- */}
      {step === 1 && (
        <>
        <SalonCover
          shopId={String(id)}
          shop={shop}
          isSaved={Boolean(isFav)}
          onBack={() => router.back()}
          onToggleSaved={toggleFavorite}
          onOpenMap={openMap}
        />
        <SlideInView key="step1" from="right" style={{flex: 1}}>
          <View style={styles.tabs}>
            <Segments items={[...TABS]} value={activeTab} onChange={setActiveTab} />
          </View>
          <ScrollView
            key={activeTab}
            style={{flex: 1}}
            contentContainerStyle={{paddingBottom: (selectedServices.length > 0 ? footerHeight : insets.bottom) + 24}}
          >
            {renderTab()}
          </ScrollView>
        </SlideInView>
        </>
      )}

      {/* --- STEP 2: BARBER & SLOT --- */}
      {step === 2 && (
        <SlideInView key="step2" from="right" style={{flex: 1}}>
        <ScrollView style={{flex: 1}} contentContainerStyle={{paddingBottom: footerHeight + 24}}>
            <View style={styles.firstSection}><Section title="Barber" /></View>
            <BarberChips
                options={[{ id: 'any', name: 'Anyone' }, ...barbers.map((b: any) => ({ id: b._id, name: b.name }))]}
                selected={selectedBarberId}
                onSelect={(barberId) => { setSelectedBarberId(barberId); setSelectedTime(null); }}
            />

            <Section title="Day" right={formatBookingDay(selectedDay)} />
            <BookingDayRow
                days={listDays(today, 7)}
                selected={selectedDay}
                onSelect={(day) => { setPickedDay(day); setSelectedTime(null); }}
            />

            <Section title="Time" />
            {!shop?.blockCustomBookings && (
                <Segments
                    items={[{ key: 'earliest', label: 'Earliest' }, { key: 'schedule', label: 'Pick a time' }]}
                    value={bookingType}
                    onChange={(type) => {
                        if (type === bookingType) return;
                        setBookingType(type);
                        if (type === 'schedule') setSelectedTime(null);
                    }}
                />
            )}
            {renderTimes()}
        </ScrollView>
        </SlideInView>
      )}

      {/* --- STEP 3: SUMMARY & PAYMENT --- */}
      {step === 3 && (
         <SlideInView key="step3" from="right" style={{flex: 1}}>
         <ScrollView style={{flex: 1}} contentContainerStyle={{paddingBottom: footerHeight + 24}}>
            <View style={styles.firstSection}><Section title="Your visit" /></View>
            <Group>
                <InfoRow label="Salon" value={shop?.name || ''} />
                <InfoRow label="Time" value={`${formatBookingDay(selectedDay)}, ${selectedTime}`} />
                <InfoRow
                    label="Barber"
                    value={selectedBarberId === 'any' ? 'Anyone' : barbers.find((b:any) => b._id === selectedBarberId)?.name}
                />
            </Group>

            <Section title="Price" />
            <Group>
                {selectedServices.map((s) => (
                    <InfoRow key={s._id} label={s.type === 'combo' ? `${s.name} (combo)` : s.name} value={formatMoney(s.price)} />
                ))}
                {(selectedServices.length > 1 || config.userDiscountRate > 0) && (
                    <InfoRow label="Subtotal" value={formatMoney(calculateTotal())} />
                )}
                {config.userDiscountRate > 0 && (
                    <InfoRow label={`Discount (${config.userDiscountRate}%)`} value={`− ${formatMoney(discount)}`} />
                )}
                {walletBalance > 0 && (
                    <Row
                        title="Use account credit"
                        subtitle={`${formatMoney(walletBalance)} available`}
                        right={(
                            <AppSwitch
                                value={useWalletCredit}
                                onChange={setUseWalletCredit}
                                label={`Use account credit, ${formatMoney(walletBalance)} available`}
                            />
                        )}
                    />
                )}
                {walletCreditPreview > 0 && (
                    <InfoRow label="Account credit" value={`− ${formatMoney(walletCreditPreview)}`} />
                )}
                <InfoRow
                    strong
                    label={!requiresPayment ? 'Total' : paymentMethod === 'cash' ? 'Pay at the salon' : 'Pay now'}
                    value={formatMoney(amountDuePreview)}
                />
            </Group>

            {requiresPayment && (
              <>
                <Section title="Payment" />
                <Group>
                    <PayOption
                        icon={Banknote}
                        title="Pay at the salon"
                        note={cashLimitsError
                          ? 'Could not check your monthly limit'
                          : cashAllowed
                            ? `${cashLimits.remaining} of ${cashLimits.limit} cash bookings left this month`
                            : `All ${cashLimits.limit} cash bookings used this month`}
                        noteTone={cashLimitsError ? 'danger' : 'muted'}
                        checked={cashAllowed && paymentMethod === 'cash'}
                        disabled={!cashAllowed}
                        onPress={() => setPaymentMethod('cash')}
                    />
                    {config.onlinePaymentsEnabled ? (
                        <PayOption
                            icon={CreditCard}
                            title="Pay online"
                            note="UPI, cards and wallets"
                            checked={paymentMethod === 'online'}
                            onPress={() => setPaymentMethod('online')}
                        />
                    ) : (
                        <Row icon={CreditCard} title="Pay online" titleTone="muted" valueNote="Coming soon" />
                    )}
                </Group>
              </>
            )}

            <Text style={[styles.policy, {color: colors.textMuted}]}>
                {usesPrepaid
                  ? 'Cancel at least 2 hours before your visit to get prepaid money back as account credit. After that, or if you miss the visit, you may not get it back.'
                  : 'Plans changed? Please cancel at least 2 hours before your visit.'}
                {shop?.autoApproveBookings === false
                  && ` The salon has to accept this booking first.${usesPrepaid ? ' If it does not, you get your money back as account credit.' : ''}`}
            </Text>

         </ScrollView>
         </SlideInView>
      )}

      {selectedServices.length > 0 && (
          <View
            style={[styles.footer, {backgroundColor: colors.card, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 16) + 4}]}
            onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
          >
             {payNotice && (
                <Text style={[styles.payNotice, {color: colors.text, backgroundColor: colors.surfaceSoft}]} accessibilityLiveRegion="polite">
                    {payNotice}
                </Text>
             )}
             {step < 3 ? (
                <View style={styles.footerRow}>
                    <View style={{flex: 1}}>
                        <Text style={[styles.footerPrice, {color: colors.text}]}>{formatMoney(discountedTotal)}</Text>
                        <Text style={[styles.footerSub, {color: colors.textMuted}]} numberOfLines={1}>
                            {selectedServices.length} {selectedServices.length === 1 ? 'service' : 'services'} · {calculateDuration()} min
                        </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.nextBtn, {backgroundColor: colors.buttonBackground}, (step === 2 && (!selectedTime || loadingSlots)) && {opacity: 0.4}]}
                      disabled={step === 2 && (!selectedTime || loadingSlots)}
                      onPress={() => {
                        if (payNotice !== NOT_CONFIRMED) setPayNotice(null);
                        setStep(step + 1);
                      }}
                      accessibilityRole="button"
                    >
                        <Text style={[styles.nextBtnText, {color: colors.buttonText}]}>Continue</Text>
                    </TouchableOpacity>
                </View>
             ) : (
                <>
                    <View style={[styles.footerRow, {marginBottom: 14}]}>
                        <View style={{flex: 1}}>
                            <Text style={[styles.footerTitle, {color: colors.text}]} numberOfLines={1}>
                                {formatBookingDay(selectedDay)}, {selectedTime}
                            </Text>
                            <Text style={[styles.footerSub, {color: colors.textMuted}]} numberOfLines={1}>{serviceSummary}</Text>
                        </View>
                        <View style={{alignItems: 'flex-end'}}>
                            <Text style={[styles.footerTitle, {color: colors.text}]}>{formatMoney(amountDuePreview)}</Text>
                            <Text style={[styles.footerSub, {color: colors.textMuted}]}>
                                {!requiresPayment ? 'Paid with credit' : paymentMethod === 'online' ? 'Pay now' : 'Pay at the salon'}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity
                      style={[styles.confirmBtn, {backgroundColor: colors.buttonBackground, opacity: !canPay ? 0.4 : isSubmitting ? 0.7 : 1}]}
                      onPress={handleBook}
                      disabled={isSubmitting || !canPay}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                    >
                        {isSubmitting
                          ? <ActivityIndicator color={colors.buttonText}/>
                          : <Text style={[styles.nextBtnText, {color: colors.buttonText}]}>
                              {!canPay ? 'Monthly limit reached' : requiresPayment && paymentMethod === 'online' ? payNotice === NOT_CONFIRMED ? 'Check payment again' : `Pay ${formatMoney(amountDuePreview)} and book` : 'Confirm booking'}
                            </Text>}
                    </TouchableOpacity>
                </>
             )}
          </View>
      )}

      {/* FULL SCREEN IMAGE VIEWER */}
      {viewingImage && (
        <View style={styles.fullScreenViewer}>
             <TouchableOpacity style={styles.viewerCloseArea} onPress={() => setViewingImage(null)} accessibilityLabel="Close photo" />
             <RemoteImage uri={viewingImage} style={styles.viewerImage} resizeMode="contain" />
             <TouchableOpacity
               style={[styles.viewerCloseBtn, { top: insets.top + 8 }]}
               onPress={() => setViewingImage(null)}
               accessibilityRole="button"
               accessibilityLabel="Close"
             >
                 <X size={24} color="white" />
             </TouchableOpacity>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { paddingTop: 16 },
  combos: { gap: 12 },
  photo: { width: '100%', height: '100%' },
  // Right under the header the usual space above a section is too much.
  firstSection: { marginTop: -12 },
  policy: { fontSize: 13, lineHeight: 19, marginTop: 16, paddingHorizontal: 24 },
  payNotice: { fontSize: 13, lineHeight: 18, padding: 12, borderRadius: 12, overflow: 'hidden', marginBottom: 14 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  footerPrice: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  footerTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  footerSub: { fontSize: 13, marginTop: 2 },
  nextBtn: { minHeight: 50, paddingHorizontal: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  confirmBtn: { minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  nextBtnText: { fontWeight: '700', fontSize: 16 },

  fullScreenViewer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.96)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  viewerCloseArea: { ...StyleSheet.absoluteFillObject },
  viewerImage: { width: '100%', height: '80%', backgroundColor: 'transparent', pointerEvents: 'none' },
  viewerCloseBtn: { position: 'absolute', right: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
