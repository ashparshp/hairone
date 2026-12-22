import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, BackHandler, Linking } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useBooking } from '../../context/BookingContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext'; 
import { SlideInView } from '../../components/AnimatedViews'; 
import { UserAvatar } from '../../components/UserAvatar';
import { RemoteImage } from '../../components/RemoteImage';
import { ShopDetailTabSkeleton } from '../../components/ShopDetailSkeleton';
import api, { getShopReviews } from '../../services/api';
import { openRazorpayCheckout } from '../../services/razorpay';
import {
  createBookingPaymentOrder,
  resumePendingPayment,
  verifyBookingPaymentWithRecovery,
} from '../../services/payments';
import {
  clearPendingPayment,
  getPendingPayment,
  savePendingPayment,
} from '../../services/pendingPayment';
import { toggleFavoriteShop } from '../../services/favorites';
import { ChevronLeft, Star, Clock, Check, Calendar, User, Banknote, CreditCard, Heart, MapPin, MessageSquare, Plus, Image as ImageIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatLocalDate } from '../../utils/date';
import { formatBookingDay } from '../../utils/bookingDisplay';
import { getBookingId } from '../../utils/ticket';
import { matchRebookServices, parseRebookParam } from '../../utils/rebook';
import { getStableImageKey, peekShopCover, rememberShopCover } from '../../utils/shopImageCache';

const money = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;

export default function ShopDetailsScreen() {
  const params = useLocalSearchParams();
  const { id, name, address, rating, reviewCount, rebook } = params;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const { user, login, token, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { colors, theme } = useTheme(); 
  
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
  // If we have partial data (name), don't show full page loading spinner
  const [loading, setLoading] = useState(!name);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [config, setConfig] = useState({ userDiscountRate: 0, onlinePaymentsEnabled: false, razorpayKeyId: null as string | null });

  // --- WIZARD STATE ---
  const [step, setStep] = useState(1); 
  const [selectedServices, setSelectedServices] = useState<any[]>([]); 
  const [selectedBarberId, setSelectedBarberId] = useState<string>('any'); 
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online'>('cash');
  const [bookingType, setBookingType] = useState<'earliest' | 'schedule'>('earliest'); 

  // TABS
  const [activeTab, setActiveTab] = useState<'services' | 'combos' | 'reviews' | 'gallery'>('services');

  // GALLERY STATE
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [cashLimits, setCashLimits] = useState({ limit: 5, used: 0, remaining: 5 });
  const [cashLimitsError, setCashLimitsError] = useState(false);
  const [useWalletCredit, setUseWalletCredit] = useState(true);

  const isDark = theme === 'dark';

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const isSlotValid = useCallback((time: string) => {
    if (!shop) return true;
    const today = new Date();
    const isToday = selectedDate.getDate() === today.getDate() &&
                    selectedDate.getMonth() === today.getMonth() &&
                    selectedDate.getFullYear() === today.getFullYear();
    if (!isToday) return true;
    const [hours, minutes] = time.split(':').map(Number);
    const slotDate = new Date(selectedDate);
    slotDate.setHours(hours, minutes, 0, 0);
    const minNotice = shop.minBookingNotice || 0;
    const buffer = shop.bufferTime || 0;
    const cutoff = new Date(currentTime.getTime() + (minNotice + buffer) * 60000);
    return slotDate > cutoff;
  }, [shop, selectedDate, currentTime]);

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

  useEffect(() => {
    let cancelled = false;
    const shopId = String(id || "");
    if (!shopId) return;

    const resume = async () => {
      const pending = await getPendingPayment();
      if (cancelled || !pending || pending.shopId !== shopId) return;

      try {
        // If checkout returned payment ids before a crash, finish verify/recovery.
        if (pending.razorpayPaymentId && pending.razorpaySignature) {
          try {
            const verifyResponse = await verifyBookingPaymentWithRecovery({
              paymentOrderId: pending.paymentOrderId,
              razorpayOrderId: pending.razorpayOrderId,
              razorpayPaymentId: pending.razorpayPaymentId,
              razorpaySignature: pending.razorpaySignature,
            });
            if (cancelled) return;
            await clearPendingPayment();
            const bookingId =
              getBookingId(verifyResponse.booking) ||
              verifyResponse.bookingId ||
              verifyResponse.paymentOrder?.bookingId ||
              null;
            await refreshUser();
            showToast("Payment confirmed", "success");
            if (bookingId) {
              router.replace({
                pathname: "/salon/success",
                params: { bookingId },
              } as any);
            }
            return;
          } catch (verifyErr: any) {
            const msg =
              verifyErr?.response?.data?.message ||
              verifyErr?.message ||
              "";
            if (msg.includes("credited to your account")) {
              if (cancelled) return;
              await clearPendingPayment();
              await refreshUser();
              showToast(msg, "success");
              return;
            }
            // Fall through to status poll
          }
        }

        const paymentOrder = await resumePendingPayment(pending.paymentOrderId);
        if (cancelled || !paymentOrder) return;

        if (paymentOrder.status === "paid") {
          await clearPendingPayment();
          await refreshUser();
          showToast("Payment confirmed", "success");
          if (paymentOrder.bookingId) {
            router.replace({
              pathname: "/salon/success",
              params: { bookingId: paymentOrder.bookingId },
            } as any);
          }
          return;
        }

        if (
          paymentOrder.status === "failed" &&
          paymentOrder.failureReason?.includes("credited")
        ) {
          await clearPendingPayment();
          await refreshUser();
          showToast(paymentOrder.failureReason, "success");
          return;
        }

        if (
          paymentOrder.status === "created" ||
          paymentOrder.status === "processing"
        ) {
          showToast("Complete your payment", "info");
          return;
        }

        // expired / failed without credit
        await clearPendingPayment();
      } catch {
        // Keep pending; user can retry booking/checkout
      }
    };

    resume();
    return () => {
      cancelled = true;
    };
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
  }, [step, selectedDate, selectedBarberId]);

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
      const dateStr = formatLocalDate(selectedDate);
      setCashLimitsError(false);
      api.get(`/bookings/limits?date=${dateStr}`).then((res) => {
        setCashLimits(res.data);
        if (res.data.remaining <= 0 && paymentMethod === 'cash' && config.onlinePaymentsEnabled) {
          setPaymentMethod('online');
        }
      }).catch(() => {
        setCashLimitsError(true);
      });
    }
  }, [step, user, selectedDate]);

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
      } catch (err) {
        if (__DEV__) console.log('Reviews fetch error', err);
        showToast("Could not load reviews", "error");
      }
    } catch (e) {
      if (__DEV__) console.log(e);
      showToast("Could not load shop details.", "error");
    } finally {
      setLoading(false);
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
  const discountedTotal = calculateTotal() * (1 - config.userDiscountRate / 100);
  const walletCreditPreview = useWalletCredit
    ? Math.min(walletBalance, discountedTotal)
    : 0;
  const amountDuePreview = Math.max(0, discountedTotal - walletCreditPreview);
  const requiresPayment = amountDuePreview > 0;
  const cashAllowed = cashLimitsError || cashLimits.remaining > 0;
  const canPay = !requiresPayment || cashAllowed || config.onlinePaymentsEnabled;
  const usesPrepaid = walletCreditPreview > 0 || (requiresPayment && paymentMethod === 'online');
  const serviceSummary = selectedServices.length === 1 ? selectedServices[0].name : `${selectedServices.length} services`;

  const slotsSeq = useRef(0);
  const fetchSlots = async () => {
    const seq = ++slotsSeq.current;
    setLoadingSlots(true);
    setSlots([]);
    try {
        const dateStr = formatLocalDate(selectedDate);
        const duration = calculateDuration();
        const bId = selectedBarberId; 
        const res = await api.post('/shops/slots', {
            shopId: id,
            barberId: bId,
            date: dateStr,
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
        showToast("Could not load available times", "error");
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

  const handleBook = async () => {
    if (!user) return showToast("Please log in to book", "error");
    if (user.isFlagged) {
      return showToast("Your account is restricted from making bookings.", "error");
    }
    if (!selectedTime) return showToast("Please select a time slot", "error");
    if (selectedServices.length === 0) return showToast("Please select at least one service", "error");
    if (submitLockRef.current || isSubmitting) return;

    const dateStr = formatLocalDate(selectedDate);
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
        date: dateStr,
        startTime: selectedTime,
        bookingMode: bookingType === 'earliest' ? 'earliest' : 'schedule',
        applyWalletCredit: useWalletCredit && walletBalance > 0,
    };

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
        let confirmedBookingId: string | null = null;

        if (!requiresPayment) {
            if (config.onlinePaymentsEnabled && config.razorpayKeyId) {
                const orderResponse = await createBookingPaymentOrder(bookingPayload);
                if (!orderResponse.walletOnly) {
                    throw new Error('Unexpected payment required');
                }
                await clearPendingPayment();
                confirmedBookingId = getBookingId(orderResponse.booking);
                await refreshUser();
                showToast(
                  orderResponse.summary.walletCreditApplied
                    ? `Booking confirmed — ₹${orderResponse.summary.walletCreditApplied.toFixed(2)} account credit used`
                    : "Booking confirmed!",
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
                  walletCreditPreview > 0
                    ? `Booking confirmed — ₹${walletCreditPreview.toFixed(2)} account credit used`
                    : "Booking confirmed!",
                  "success",
                );
            }
        } else if (paymentMethod === 'online') {
            if (!config.onlinePaymentsEnabled || !config.razorpayKeyId) {
                showToast("Online payments are not available right now", "error");
                return;
            }
            if (amountDuePreview > 0 && amountDuePreview < 1) {
                showToast("Remaining amount is below ₹1. Use more account credit or pay fully online.", "error");
                return;
            }

            const orderResponse = await createBookingPaymentOrder(bookingPayload);

            if (orderResponse.walletOnly) {
                await clearPendingPayment();
                confirmedBookingId = getBookingId(orderResponse.booking);
                await refreshUser();
                showToast(
                  orderResponse.summary.walletCreditApplied
                    ? `Booking confirmed — ₹${orderResponse.summary.walletCreditApplied.toFixed(2)} account credit used`
                    : "Booking confirmed!",
                  "success",
                );
            } else {
                const { paymentOrder, checkout, summary } = orderResponse;

                await savePendingPayment({
                  paymentOrderId: paymentOrder!.id,
                  razorpayOrderId: checkout!.orderId || paymentOrder!.razorpayOrderId,
                  shopId: String(shop._id),
                  createdAt: Date.now(),
                });

                const paymentResult = await openRazorpayCheckout({
                    keyId: checkout!.keyId || config.razorpayKeyId,
                    orderId: checkout!.orderId,
                    amountPaise: checkout!.amountPaise,
                    currency: checkout!.currency,
                    referenceId: checkout!.referenceId,
                    name: 'HairOne',
                    description: `${summary!.shopName} · ${checkout!.referenceId}`,
                    prefill: {
                        name: user?.name || undefined,
                        contact: user?.phone || undefined,
                        email: user?.email || undefined,
                    },
                });

                if (paymentResult.razorpay_order_id !== checkout!.orderId) {
                    throw new Error('Payment order mismatch');
                }

                await savePendingPayment({
                  paymentOrderId: paymentOrder!.id,
                  razorpayOrderId: paymentResult.razorpay_order_id,
                  shopId: String(shop._id),
                  createdAt: Date.now(),
                  razorpayPaymentId: paymentResult.razorpay_payment_id,
                  razorpaySignature: paymentResult.razorpay_signature,
                });

                const verifyResponse = await verifyBookingPaymentWithRecovery({
                    paymentOrderId: paymentOrder!.id,
                    razorpayOrderId: paymentResult.razorpay_order_id,
                    razorpayPaymentId: paymentResult.razorpay_payment_id,
                    razorpaySignature: paymentResult.razorpay_signature,
                });

                await clearPendingPayment();

                confirmedBookingId =
                  getBookingId(verifyResponse.booking) ||
                  verifyResponse.bookingId ||
                  verifyResponse.paymentOrder?.bookingId ||
                  null;

                await refreshUser();
                const paidViaRazorpay = summary!.amountDue ?? summary!.finalPrice;
                showToast(
                  summary!.walletCreditApplied
                    ? `Paid ₹${paidViaRazorpay.toFixed(2)} online + ₹${summary!.walletCreditApplied.toFixed(2)} credit — booking confirmed!`
                    : `Paid ₹${summary!.finalPrice.toFixed(2)} — booking confirmed!`,
                  "success",
                );
            }
        } else {
            const res = await api.post('/bookings', {
                ...bookingPayload,
                paymentMethod: 'CASH',
            });
            confirmedBookingId = getBookingId(res.data);
            await refreshUser();
            const cashDue = amountDuePreview;
            showToast(
              walletCreditPreview > 0
                ? `Booking confirmed — pay ₹${cashDue.toFixed(2)} at salon (₹${walletCreditPreview.toFixed(2)} credit applied)`
                : "Booking Confirmed!",
              "success",
            );
        }

        if (fetchBookings) fetchBookings();

        if (confirmedBookingId) {
          router.replace({
            pathname: "/salon/success",
            params: { bookingId: confirmedBookingId },
          } as any);
          return;
        }

        const homeRoute =
          user?.role === 'owner'
            ? '/(tabs)/dashboard'
            : user?.role === 'admin'
              ? '/admin/(tabs)'
              : '/(tabs)/bookings';
        router.replace(homeRoute as any);
    } catch (e: any) {
        console.log("Booking Error:", e);
        const serverMsg = e.response?.data?.message || e.message || "Booking failed";
        if (serverMsg.includes('credited to your account')) {
            await clearPendingPayment();
            await refreshUser();
            showToast(serverMsg, "success");
            return;
        }
        const msg = e?.message === 'Payment cancelled'
            ? 'Payment cancelled'
            : serverMsg;
        if (e?.message === 'Payment cancelled') {
            await clearPendingPayment();
        }
        showToast(msg, "error");
    } finally {
        submitLockRef.current = false;
        setIsSubmitting(false);
    }
  };

  if (loading && !shop) return <View style={[styles.center, {backgroundColor: colors.background}]}><ActivityIndicator color={colors.tint} size="large"/></View>;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      
      {/* --- STEP 1 HEADER --- */}
      {step === 1 && (
        <View style={styles.headerImageContainer}>
             <RemoteImage
               uri={shop?.image}
               recyclingKey={String(id)}
               priority="high"
               transition={0}
               style={styles.headerImage}
               resizeMode="cover"
             />
             <View style={styles.overlay} />
             
             <TouchableOpacity style={styles.backBtnAbsolute} onPress={() => router.back()}>
                <ChevronLeft color="white" size={24} />
             </TouchableOpacity>

             <TouchableOpacity style={styles.favBtnAbsolute} onPress={toggleFavorite}>
                <Heart size={24} color={isFav ? colors.tint : "white"} fill={isFav ? colors.tint : "transparent"} />
             </TouchableOpacity>

             <View style={styles.shopMeta}>
                <Text style={styles.shopTitle}>{shop?.name}</Text>
                <TouchableOpacity onPress={() => {
                    const lat = shop?.coordinates?.lat;
                    const lng = shop?.coordinates?.lng;
                    const query = lat && lng ? `${lat},${lng}` : shop?.address;
                    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
                }}>
                    <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4}}>
                        <MapPin size={14} color="#cbd5e1" />
                        <Text style={[styles.shopAddress, {textDecorationLine: 'underline'}]}>{shop?.address}</Text>
                    </View>
                </TouchableOpacity>

                <View style={[styles.ratingBadge, {backgroundColor: colors.tint}]}>
                    <Star size={14} color="black" fill="black"/>
                    <Text style={{fontWeight:'bold', fontSize:12, color:'black'}}> {shop?.rating || 0} ({shop?.reviewCount || 0} reviews)</Text>
                </View>
             </View>
        </View>
      )}

      {/* --- NAV HEADER (Steps 2 & 3) --- */}
      {step > 1 && (
         <View style={[styles.navHeader, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => setStep(step - 1)}>
                <ChevronLeft color={colors.text} size={24} />
            </TouchableOpacity>
            <Text style={[styles.navTitle, { color: colors.text }]}>
                {step === 2 ? 'Select Professional & Time' : 'Review & Pay'}
            </Text>
            <View style={{width: 24}} />
         </View>
      )}

      {/* --- STEP 1: SELECT SERVICES --- */}
      {step === 1 && (
        <SlideInView key="step1" from="right" style={{flex: 1}}>
        <View style={{flex: 1}}>
            {/* TABS */}
            <View style={[styles.tabs, {borderColor: colors.border, backgroundColor: colors.card, marginHorizontal: 20, marginTop: 20}]}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'services' && { backgroundColor: colors.tint }]}
                    onPress={() => setActiveTab('services')}
                >
                    <Text style={[styles.tabText, activeTab === 'services' ? {color: '#000'} : {color: colors.text}]}>Services</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'combos' && { backgroundColor: colors.tint }]}
                    onPress={() => setActiveTab('combos')}
                >
                    <Text style={[styles.tabText, activeTab === 'combos' ? {color: '#000'} : {color: colors.text}]}>Combos</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'reviews' && { backgroundColor: colors.tint }]}
                    onPress={() => setActiveTab('reviews')}
                >
                    <Text style={[styles.tabText, activeTab === 'reviews' ? {color: '#000'} : {color: colors.text}]}>Reviews</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'gallery' && { backgroundColor: colors.tint }]}
                    onPress={() => setActiveTab('gallery')}
                >
                    <Text style={[styles.tabText, activeTab === 'gallery' ? {color: '#000'} : {color: colors.text}]}>Gallery</Text>
                </TouchableOpacity>
            </View>

            <ScrollView style={{flex: 1}} contentContainerStyle={{padding: 20, paddingBottom: footerHeight + 24}}>

                {/* SERVICES LIST (BIGGER FONT ON NAME) */}
                {activeTab === 'services' && (
                    <>
                    <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Services</Text>
                    {detailsLoading ? (
                        <ShopDetailTabSkeleton variant="services" />
                    ) : (
                    <>
                    {shop?.services && shop.services.filter((s: any) => s.isAvailable !== false).map((service: any, index: number) => {
                        const isSelected = selectedServices.find(s => s._id === service._id);
                        
                        // Colors
                        const cardBg = isDark ? '#000000' : '#ffffff';
                        const borderColor = isSelected ? '#10b981' : (isDark ? '#27272a' : '#e5e7eb');
                        const priceColor = isDark ? '#facc15' : '#0f172a'; // Yellow/Gold in dark mode

                        return (
                            <TouchableOpacity 
                                key={index} 
                                activeOpacity={0.9}
                                style={[styles.serviceCardNew, { backgroundColor: cardBg, borderColor: borderColor, borderWidth: isSelected ? 2 : 1 }]} 
                                onPress={() => toggleService(service)}
                            >
                                {/* TOP ROW: Service Name & Price */}
                                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12}}>
                                    <View style={{flex: 1, paddingRight: 10}}>
                                        {/* FONT SIZE INCREASED TO 20 */}
                                        <Text style={[styles.serviceNameNew, {color: colors.text, fontSize: 20}]}>{service.name}</Text>
                                    </View>
                                    <View style={{alignItems: 'flex-end'}}>
                                        <Text style={[styles.servicePriceNew, {color: priceColor, fontSize: 16}]}>
                                            ₹{(service.price * (1 - config.userDiscountRate / 100)).toFixed(2)}
                                        </Text>
                                        {config.userDiscountRate > 0 && (
                                            <Text style={{textDecorationLine: 'line-through', color: colors.textMuted, fontSize: 11}}>
                                                ₹{service.price}
                                            </Text>
                                        )}
                                    </View>
                                </View>

                                {/* BOTTOM ROW: Duration & Add Button */}
                                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                                    {/* Left: Duration & Discount Tag */}
                                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                                            <Clock size={14} color={colors.textMuted} />
                                            <Text style={{color: colors.textMuted, fontSize: 14, fontWeight: '500'}}>{service.duration} mins</Text>
                                        </View>
                                        
                                        {config.userDiscountRate > 0 && (
                                            <View style={styles.tagDiscountSmall}>
                                                <Text style={{color: '#fff', fontSize: 9, fontWeight: 'bold'}}>{config.userDiscountRate}% OFF</Text>
                                            </View>
                                        )}
                                    </View>

                                    {/* Right: Add Button */}
                                    <View style={[styles.addBtn, { backgroundColor: isSelected ? '#10b981' : (isDark ? '#27272a' : '#f1f5f9') }]}>
                                        {isSelected ? (
                                            <View style={{flexDirection:'row', alignItems:'center', gap: 4}}>
                                                <Check size={14} color="#fff" strokeWidth={3}/>
                                                <Text style={{color: '#fff', fontSize: 11, fontWeight: 'bold'}}>ADDED</Text>
                                            </View>
                                        ) : (
                                            <View style={{flexDirection:'row', alignItems:'center', gap: 4}}>
                                                <Plus size={14} color={isDark ? '#fff' : '#0f172a'} />
                                                <Text style={{color: isDark ? '#fff' : '#0f172a', fontSize: 11, fontWeight: 'bold'}}>ADD</Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                    {(!shop?.services || shop.services.filter((s: any) => s.isAvailable !== false).length === 0) && (
                        <Text style={{color: colors.textMuted, fontStyle: 'italic'}}>No services available.</Text>
                    )}
                    </>
                    )}
                    </>
                )}

                {/* COMBOS LIST (UPDATED CARD UI) */}
                {activeTab === 'combos' && (
                    <>
                    <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Exclusive Packages</Text>
                    {detailsLoading ? (
                        <ShopDetailTabSkeleton variant="combos" />
                    ) : (
                    <>
                    {shop?.combos && shop.combos.filter((c: any) => c.isAvailable !== false).map((combo: any, index: number) => {
                        const isSelected = selectedServices.find(s => s._id === combo._id);
                        
                        // Calculations
                        const finalPrice = combo.price * (1 - config.userDiscountRate / 100);
                        const savings = combo.originalPrice - combo.price;
                        
                        // Colors
                        const cardBg = isDark ? '#000000' : '#ffffff';
                        const innerBg = isDark ? '#18181b' : '#f8fafc';
                        const priceColor = isDark ? '#facc15' : '#0f172a';
                        const borderColor = isSelected ? '#10b981' : (isDark ? '#27272a' : '#e5e7eb');
                        const dividerColor = isDark ? '#3f3f46' : '#cbd5e1';

                        return (
                            <TouchableOpacity 
                                key={index} 
                                activeOpacity={0.95}
                                style={[styles.comboContainer, { backgroundColor: cardBg, borderColor: borderColor, borderWidth: isSelected ? 2 : 1 }]} 
                                onPress={() => toggleService(combo, true)}
                            >
                                {/* Header Section */}
                                <View style={styles.comboHeader}>
                                    <View style={{ flex: 1, paddingRight: 10 }}>
                                        <Text style={[styles.comboTitle, { color: colors.text }]}>{combo.name}</Text>
                                        <View style={styles.comboMetaRow}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                                <Clock size={12} color={colors.textMuted} />
                                                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textMuted }}>{combo.duration} mins</Text>
                                                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.textMuted }} />
                                                <Text style={{ fontSize: 12, fontWeight: '500', color: colors.textMuted }}>{combo.items?.length || 0} items</Text>
                                            </View>
                                        </View>
                                    </View>

                                    {/* Price Stack */}
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text style={[styles.comboFinalPrice, { color: priceColor }]}>
                                            ₹{finalPrice.toFixed(2)}
                                        </Text>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            {config.userDiscountRate > 0 && (
                                                <Text style={[styles.comboStrike, { color: colors.textMuted }]}>
                                                    ₹{combo.price.toFixed(2)}
                                                </Text>
                                            )}
                                            {combo.originalPrice > combo.price && (
                                                <Text style={[styles.comboStrike, { color: colors.textMuted }]}>
                                                    ₹{combo.originalPrice.toFixed(2)}
                                                </Text>
                                            )}
                                        </View>
                                    </View>
                                </View>

                                {/* Inner Breakdown Card */}
                                <View style={[styles.comboBreakdownCard, { backgroundColor: innerBg, borderColor: isDark ? '#27272a' : '#e2e8f0' }]}>
                                    <View style={styles.comboBreakdownHeader}>
                                        <Text style={[styles.comboBreakdownTitle, {color: isDark ? '#e4e4e7' : '#334155', marginBottom: 0}]}>Package Breakdown</Text>
                                        {savings > 0 && (
                                            <View style={styles.tagSavings}>
                                                <Text style={styles.tagText}>Save ₹{savings.toFixed(2)}</Text>
                                            </View>
                                        )}
                                    </View>
                                    
                                    {/* Items List */}
                                    <View style={{ marginBottom: 16 }}>
                                        {getServiceObjectsFromIds(combo.items).map((s: any, i: number) => (
                                            <View key={i} style={styles.comboItemRow}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textMuted }} />
                                                    <Text style={{ color: isDark ? '#d4d4d8' : '#475569', fontSize: 13, fontWeight: '500' }}>{s.name}</Text>
                                                </View>
                                                <Text style={{ color: isDark ? '#ffffff' : '#1e293b', fontWeight: '600', fontSize: 13 }}>₹{s.price.toFixed(2)}</Text>
                                            </View>
                                        ))}
                                    </View>

                                    {/* Dashed Divider */}
                                    <View style={[styles.dashedDivider, { borderColor: dividerColor }]} />

                                    {/* Calculations */}
                                    <View style={{ gap: 6 }}>
                                        <View style={styles.comboCalcRow}>
                                            <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '500' }}>Total Value</Text>
                                            <Text style={{ color: colors.textMuted, fontSize: 12, textDecorationLine: 'line-through' }}>₹{combo.originalPrice.toFixed(2)}</Text>
                                        </View>
                                        <View style={styles.comboCalcRow}>
                                            <Text style={{ color: isDark ? '#d4d4d8' : '#475569', fontSize: 13, fontWeight: '500' }}>Combo Price</Text>
                                            <Text style={{ color: isDark ? '#ffffff' : '#1e293b', fontSize: 13, fontWeight: 'bold' }}>₹{combo.price.toFixed(2)}</Text>
                                        </View>
                                        {config.userDiscountRate > 0 && (
                                            <View style={styles.comboCalcRow}>
                                                <Text style={{ color: '#10b981', fontSize: 13, fontWeight: '500' }}>Extra Discount ({config.userDiscountRate}%)</Text>
                                                <Text style={{ color: '#10b981', fontSize: 13 }}>-₹{(combo.price * config.userDiscountRate / 100).toFixed(2)}</Text>
                                            </View>
                                        )}
                                        <View style={[styles.comboCalcRow, { marginTop: 8, alignItems: 'flex-end' }]}>
                                            <Text style={{ color: isDark ? '#ca8a04' : '#64748b', fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 }}>Final Price</Text>
                                            <Text style={{ color: priceColor, fontSize: 20, fontWeight: 'bold' }}>₹{finalPrice.toFixed(2)}</Text>
                                        </View>
                                    </View>
                                </View>

                                {/* Action Button */}
                                <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                                    <View style={[styles.comboBookBtn, { backgroundColor: isSelected ? '#10b981' : colors.buttonBackground }]}>
                                        <Text style={[styles.comboBookBtnText, { color: colors.buttonText }]}>
                                            {isSelected ? 'Selected' : 'Book Package'}
                                        </Text>
                                        {isSelected && (
                                            <Check size={18} color={isDark ? '#000' : '#fff'} strokeWidth={3} />
                                        )}
                                    </View>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                    {(!shop?.combos || shop.combos.filter((c: any) => c.isAvailable !== false).length === 0) && (
                        <Text style={{color: colors.textMuted, fontStyle: 'italic'}}>No combos available.</Text>
                    )}
                    </>
                    )}
                    </>
                )}

                {/* REVIEWS LIST */}
                {activeTab === 'reviews' && (
                    <>
                    <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Customer Reviews</Text>
                    {detailsLoading ? (
                        <ShopDetailTabSkeleton variant="reviews" />
                    ) : (
                    <>
                    {reviews.map((rev, index) => (
                        <View key={index} style={[styles.reviewCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
                            <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 8}}>
                                <UserAvatar
                                  uri={rev.userId?.avatar}
                                  name={rev.userId?.name || 'User'}
                                  size={32}
                                  style={{ marginRight: 8 }}
                                />
                                <View>
                                    <Text style={{color: colors.text, fontWeight: 'bold'}}>{rev.userId?.name || 'User'}</Text>
                                    <View style={{flexDirection: 'row'}}>
                                        {[1,2,3,4,5].map(s => (
                                            <Star key={s} size={10} color={s <= rev.rating ? colors.tint : colors.textMuted} fill={s <= rev.rating ? colors.tint : 'transparent'} />
                                        ))}
                                    </View>
                                </View>
                                <Text style={{marginLeft: 'auto', color: colors.textMuted, fontSize: 10}}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
                            </View>
                            {rev.comment && <Text style={{color: colors.text, fontSize: 13}}>{rev.comment}</Text>}
                        </View>
                    ))}
                    {reviews.length === 0 && (
                        <View style={{alignItems: 'center', padding: 20}}>
                            <MessageSquare size={48} color={colors.textMuted} />
                            <Text style={{color: colors.textMuted, marginTop: 10}}>No reviews yet.</Text>
                        </View>
                    )}
                    </>
                    )}
                    </>
                )}

                {/* GALLERY LIST */}
                {activeTab === 'gallery' && (
                    <>
                    <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Shop Portfolio</Text>

                    {detailsLoading ? (
                        <ShopDetailTabSkeleton variant="gallery" />
                    ) : shop?.gallery && shop.gallery.length > 0 ? (
                        <View style={styles.galleryGrid}>
                            {shop.gallery.map((img: string, idx: number) => (
                                <TouchableOpacity
                                    key={idx}
                                    style={[styles.galleryItem, { borderColor: colors.border }]}
                                    onPress={() => setViewingImage(img)}
                                >
                                    <RemoteImage uri={img} recyclingKey={img} style={styles.galleryImage} resizeMode="cover" />
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : (
                        <View style={{alignItems: 'center', padding: 20}}>
                            <ImageIcon size={48} color={colors.textMuted} />
                            <Text style={{color: colors.textMuted, marginTop: 10}}>No images in gallery.</Text>
                        </View>
                    )}
                    </>
                )}

            </ScrollView>
        </View>
        </SlideInView>
      )}

      {/* --- STEP 2: BARBER & SLOT --- */}
      {step === 2 && (
        <SlideInView key="step2" from="right" style={{flex: 1}}>
        <ScrollView style={{flex: 1}} contentContainerStyle={{padding: 20, paddingBottom: footerHeight + 24}}>
            <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Choose Professional</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom: 24}}>
                <TouchableOpacity 
                   style={[styles.barberChip, {backgroundColor: colors.card, borderColor: colors.border}, selectedBarberId === 'any' && {backgroundColor: colors.tint, borderColor: colors.tint}]}
                   onPress={() => { setSelectedBarberId('any'); setSelectedTime(null); }}
                >
                    <View style={[styles.avatarCircle, {backgroundColor: theme === 'dark' ? '#334155' : '#e2e8f0'}, selectedBarberId === 'any' && {backgroundColor: 'rgba(255,255,255,0.2)'}]}>
                       <Star size={16} color={selectedBarberId === 'any' ? 'black' : colors.text} fill={selectedBarberId === 'any' ? 'black' : 'transparent'}/>
                    </View>
                    <Text style={[styles.barberName, {color: colors.text}, selectedBarberId === 'any' && {color: 'black', fontWeight:'bold'}]}>Any Pro</Text>
                </TouchableOpacity>

                {barbers.map((b: any) => (
                    <TouchableOpacity 
                        key={b._id}
                        style={[styles.barberChip, {backgroundColor: colors.card, borderColor: colors.border}, selectedBarberId === b._id && {backgroundColor: colors.tint, borderColor: colors.tint}]}
                        onPress={() => { setSelectedBarberId(b._id); setSelectedTime(null); }}
                    >
                         <View style={[styles.avatarCircle, {backgroundColor: theme === 'dark' ? '#334155' : '#e2e8f0'}, selectedBarberId === b._id && {backgroundColor: 'rgba(255,255,255,0.2)'}]}>
                            <User size={16} color={selectedBarberId === b._id ? 'black' : colors.text}/>
                         </View>
                         <Text style={[styles.barberName, {color: colors.text}, selectedBarberId === b._id && {color: 'black', fontWeight:'bold'}]}>{b.name}</Text>
                    </TouchableOpacity>
                ))}
            </ScrollView>

            <Text style={[styles.sectionTitle, {color: colors.textMuted}]}>Select Date</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom: 24}}>
                {[0,1,2,3,4,5,6].map(days => {
                    const d = new Date();
                    d.setDate(d.getDate() + days);
                    const dateKey = formatLocalDate(d);
                    const isSelected = dateKey === formatLocalDate(selectedDate);
                    return (
                        <TouchableOpacity 
                            key={days} 
                            style={[styles.dateChip, {backgroundColor: colors.card, borderColor: colors.border}, isSelected && {backgroundColor: colors.tint, borderColor: colors.tint}]}
                            onPress={() => { setSelectedDate(d); setSelectedTime(null); }}
                        >
                            <Text style={[styles.dayText, {color: colors.textMuted}, isSelected && {color: 'black'}]}>{d.toLocaleDateString('en-US', {weekday: 'short'})}</Text>
                            <Text style={[styles.dateText, {color: colors.text}, isSelected && {color: 'black'}]}>{d.getDate()}</Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            <Text style={[styles.sectionTitle, {color: colors.textMuted}]}>Booking Option</Text>
            {shop?.blockCustomBookings ? (
                // If custom blocked, only show Earliest available card directly (no toggle needed, or just a static indicator)
                // But to keep UI consistent, let's show a single full-width button selected
                <View style={[styles.toggleContainer, {backgroundColor: colors.card, borderColor: colors.border}]}>
                    <TouchableOpacity
                        style={[styles.toggleBtn, {backgroundColor: colors.tint}]}
                        disabled={true}
                    >
                        <Text style={[styles.toggleText, { color: 'black' }]}>Earliest Available</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={[styles.toggleContainer, {backgroundColor: colors.card, borderColor: colors.border}]}>
                    <TouchableOpacity
                        style={[styles.toggleBtn, bookingType === 'earliest' && {backgroundColor: colors.tint}]}
                        onPress={() => setBookingType('earliest')}
                    >
                        <Text style={[styles.toggleText, {color: colors.textMuted}, bookingType === 'earliest' && { color: 'black' }]}>Earliest Available</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.toggleBtn, bookingType === 'schedule' && {backgroundColor: colors.tint}]}
                        onPress={() => { if (bookingType !== 'schedule') { setBookingType('schedule'); setSelectedTime(null); } }}
                    >
                        <Text style={[styles.toggleText, {color: colors.textMuted}, bookingType === 'schedule' && { color: 'black' }]}>Custom Schedule</Text>
                    </TouchableOpacity>
                </View>
            )}

            {bookingType === 'earliest' ? (
                <View style={[styles.earliestCard, {backgroundColor: colors.card, borderColor: colors.tint}]}>
                    {loadingSlots ? (
                         <ActivityIndicator color={colors.tint} />
                    ) : (slots.find(isSlotValid) ? (
                         <View style={{flexDirection:'row', alignItems:'center', gap: 12}}>
                             <Clock size={24} color={colors.tint} />
                             <View>
                                 <Text style={{color: colors.text, fontWeight:'bold', fontSize:16}}>Next Available: {slots.find(isSlotValid)}</Text>
                             </View>
                         </View>
                    ) : (
                         <Text style={{color: colors.textMuted}}>No slots available today.</Text>
                    ))}
                </View>
            ) : (
                <>
                    <Text style={[styles.sectionTitle, {color: colors.textMuted}]}>Select Time</Text>
                    {loadingSlots ? (
                        <ActivityIndicator color={colors.tint} />
                    ) : (
                        <View style={styles.slotsGrid}>
                            {slots.filter(isSlotValid).map((time, i) => (
                                <TouchableOpacity 
                                key={i} 
                                style={[styles.slotChip, {backgroundColor: colors.card, borderColor: colors.border}, selectedTime === time && {backgroundColor: colors.tint, borderColor: colors.tint}]}
                                onPress={() => setSelectedTime(time)}
                                >
                                    <Text style={[styles.slotText, {color: colors.text}, selectedTime === time && {color: 'black', fontWeight: 'bold'}]}>{time}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </>
            )}
        </ScrollView>
        </SlideInView>
      )}

      {/* --- STEP 3: SUMMARY & PAYMENT --- */}
      {step === 3 && (
         <SlideInView key="step3" from="right" style={{flex: 1}}>
         <ScrollView style={{flex: 1}} contentContainerStyle={{padding: 20, paddingBottom: footerHeight + 24}}>
            
            <View style={{marginBottom: 8}}>
                <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 0}]}>Review Details</Text>
            </View>

            <View style={[styles.receiptCard, {backgroundColor: isDark ? '#18181b' : '#f8fafc', borderColor: isDark ? '#27272a' : '#e2e8f0'}]}>
                {/* Header Info */}
                <View style={styles.receiptHeader}>
                    <View style={styles.receiptRow}>
                        <Calendar size={16} color={colors.textMuted} />
                        <Text style={[styles.receiptText, {color: colors.text}]}>{formatBookingDay(formatLocalDate(selectedDate))}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                        <Clock size={16} color={colors.textMuted} />
                        <Text style={[styles.receiptText, {color: colors.text}]}>{selectedTime}</Text>
                    </View>
                </View>

                {/* Barber Info */}
                <View style={[styles.receiptRow, {marginBottom: 16}]}>
                    <User size={16} color={colors.textMuted} />
                    <Text style={[styles.receiptText, {color: colors.text, fontWeight: '600'}]}>
                        {selectedBarberId === 'any' ? 'Any professional' : barbers.find((b:any) => b._id === selectedBarberId)?.name}
                    </Text>
                </View>

                {/* Divider */}
                <View style={[styles.dashedDivider, {borderColor: isDark ? '#3f3f46' : '#cbd5e1', marginBottom: 16}]} />

                {/* Service List */}
                <View style={{marginBottom: 16}}>
                    {selectedServices.map((s, i) => (
                        <View key={i} style={styles.receiptItem}>
                            <View style={{flex: 1, paddingRight: 8}}>
                                <Text style={{color: colors.text, fontWeight: '500', fontSize: 13}}>{s.name}</Text>
                                {s.type === 'combo' && (
                                    <Text style={{color: colors.textMuted, fontSize: 11, marginTop: 2}}>
                                        Combo Package
                                    </Text>
                                )}
                            </View>
                            <Text style={{color: colors.text, fontWeight: '600', fontSize: 13}}>{money(s.price)}</Text>
                        </View>
                    ))}
                </View>

                {/* Divider */}
                <View style={[styles.dashedDivider, {borderColor: isDark ? '#3f3f46' : '#cbd5e1', marginBottom: 16}]} />

                {/* Total Section */}
                <View style={{gap: 6}}>
                    <View style={styles.receiptRowBetween}>
                        <Text style={{color: colors.textMuted, fontSize: 13}}>Subtotal</Text>
                        <Text style={{color: colors.text, fontSize: 13}}>{money(calculateTotal())}</Text>
                    </View>
                    {config.userDiscountRate > 0 && (
                        <View style={styles.receiptRowBetween}>
                            <Text style={{color: '#10b981', fontSize: 13}}>Discount ({config.userDiscountRate}%)</Text>
                            <Text style={{color: '#10b981', fontSize: 13}}>- {money((calculateTotal() * (config.userDiscountRate / 100)))}</Text>
                        </View>
                    )}
                    {walletBalance > 0 && (
                        <TouchableOpacity
                          style={[styles.payOption, {
                            backgroundColor: isDark ? '#18181b' : '#f8fafc',
                            borderColor: useWalletCredit ? '#10b981' : (isDark ? '#27272a' : '#e2e8f0'),
                            borderWidth: useWalletCredit ? 2 : 1,
                            marginTop: 8,
                            marginBottom: 4,
                          }]}
                          onPress={() => setUseWalletCredit(!useWalletCredit)}
                        >
                          <View style={{flex: 1}}>
                            <Text style={{color: colors.text, fontWeight: '600'}}>Use account credit</Text>
                            <Text style={{color: colors.textMuted, fontSize: 12, marginTop: 2}}>
                              Available balance: {money(walletBalance)}
                            </Text>
                          </View>
                          <View style={[styles.radioCircle, {borderColor: useWalletCredit ? '#10b981' : colors.textMuted}]}>
                            {useWalletCredit && <View style={styles.radioDot} />}
                          </View>
                        </TouchableOpacity>
                    )}
                    {walletCreditPreview > 0 && (
                        <View style={styles.receiptRowBetween}>
                            <Text style={{color: '#10b981', fontSize: 13}}>Account credit</Text>
                            <Text style={{color: '#10b981', fontSize: 13}}>- {money(walletCreditPreview)}</Text>
                        </View>
                    )}
                    <View style={[styles.receiptRowBetween, {marginTop: 8}]}>
                        <Text style={{color: colors.text, fontWeight: 'bold', fontSize: 16}}>
                          {!requiresPayment
                            ? 'Total'
                            : paymentMethod === 'cash'
                              ? 'Pay at salon'
                              : 'Pay now'}
                        </Text>
                        <Text style={{color: colors.tint, fontWeight: 'bold', fontSize: 20}}>
                            {money(amountDuePreview)}
                        </Text>
                    </View>
                </View>
            </View>

            {requiresPayment && (
              <>
                <Text style={[styles.sectionTitle, {color: colors.textMuted, marginTop: 24}]}>Payment</Text>

                <View style={[styles.payCard, {backgroundColor: colors.card, borderColor: colors.border}]}>
                    <TouchableOpacity
                        activeOpacity={0.7}
                        style={[styles.payRow, !cashAllowed && {opacity: 0.5}]}
                        onPress={() => setPaymentMethod('cash')}
                        disabled={!cashAllowed}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: cashAllowed && paymentMethod === 'cash', disabled: !cashAllowed }}
                    >
                        <Banknote size={22} color={colors.tint} />
                        <View style={{flex: 1}}>
                            <Text style={[styles.payTitle, {color: colors.text}]}>Pay at the salon</Text>
                            <Text style={[styles.paySub, {color: cashLimitsError ? colors.statusDanger : colors.textMuted}]}>
                              {cashLimitsError
                                ? 'Could not check your monthly limit'
                                : cashAllowed
                                  ? `${cashLimits.remaining} of ${cashLimits.limit} cash bookings left this month`
                                  : `All ${cashLimits.limit} cash bookings used this month`}
                            </Text>
                        </View>
                        <View style={[styles.radioCircle, {borderColor: cashAllowed && paymentMethod === 'cash' ? colors.tint : colors.borderSoft}]}>
                            {cashAllowed && paymentMethod === 'cash' && <View style={[styles.radioDot, {backgroundColor: colors.tint}]} />}
                        </View>
                    </TouchableOpacity>

                    <View style={[styles.payDivider, {backgroundColor: colors.border}]} />

                    {config.onlinePaymentsEnabled ? (
                        <TouchableOpacity
                           activeOpacity={0.7}
                           style={styles.payRow}
                           onPress={() => setPaymentMethod('online')}
                           accessibilityRole="radio"
                           accessibilityState={{ checked: paymentMethod === 'online' }}
                        >
                            <CreditCard size={22} color={colors.tint} />
                            <View style={{flex: 1}}>
                                <Text style={[styles.payTitle, {color: colors.text}]}>Pay online</Text>
                                <Text style={[styles.paySub, {color: colors.textMuted}]}>UPI, cards and wallets</Text>
                            </View>
                            <View style={[styles.radioCircle, {borderColor: paymentMethod === 'online' ? colors.tint : colors.borderSoft}]}>
                                {paymentMethod === 'online' && <View style={[styles.radioDot, {backgroundColor: colors.tint}]} />}
                            </View>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.payRow}>
                            <CreditCard size={22} color={colors.textMuted} />
                            <Text style={[styles.payTitle, {flex: 1, color: colors.textMuted}]}>Pay online</Text>
                            <View style={[styles.soonTag, {backgroundColor: colors.tagBackground}]}>
                                <Text style={[styles.soonText, {color: colors.tagText}]}>Coming soon</Text>
                            </View>
                        </View>
                    )}
                </View>
              </>
            )}

            <Text style={[styles.policy, {color: colors.textMuted}]}>
                {usesPrepaid
                  ? 'Cancel at least 2 hours before your visit to get prepaid money back as account credit. After that, or if you miss the visit, you may not get it back.'
                  : 'Plans changed? Please cancel at least 2 hours before your visit.'}
            </Text>

         </ScrollView>
         </SlideInView>
      )}

      {selectedServices.length > 0 && (
          <View
            style={[styles.footer, {backgroundColor: colors.card, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 16) + 4}]}
            onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
          >
             {step < 3 ? (
                <View style={styles.footerRow}>
                    <View style={{flex: 1}}>
                        <Text style={[styles.footerPrice, {color: colors.text}]}>{money(discountedTotal)}</Text>
                        <Text style={[styles.footerSub, {color: colors.textMuted}]} numberOfLines={1}>
                            {selectedServices.length} {selectedServices.length === 1 ? 'service' : 'services'} · {calculateDuration()} min
                        </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.nextBtn, {backgroundColor: colors.buttonBackground}, (step === 2 && (!selectedTime || loadingSlots)) && {opacity: 0.4}]}
                      disabled={step === 2 && (!selectedTime || loadingSlots)}
                      onPress={() => setStep(step + 1)}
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
                                {formatBookingDay(formatLocalDate(selectedDate))}, {selectedTime}
                            </Text>
                            <Text style={[styles.footerSub, {color: colors.textMuted}]} numberOfLines={1}>{serviceSummary}</Text>
                        </View>
                        <View style={{alignItems: 'flex-end'}}>
                            <Text style={[styles.footerTitle, {color: colors.text}]}>{money(amountDuePreview)}</Text>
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
                              {!canPay ? 'Monthly limit reached' : requiresPayment && paymentMethod === 'online' ? `Pay ${money(amountDuePreview)} and book` : 'Confirm booking'}
                            </Text>}
                    </TouchableOpacity>
                </>
             )}
          </View>
      )}

      {/* FULL SCREEN IMAGE VIEWER */}
      {viewingImage && (
        <View style={styles.fullScreenViewer}>
             <TouchableOpacity style={styles.viewerCloseArea} onPress={() => setViewingImage(null)} />
             <RemoteImage uri={viewingImage} style={styles.viewerImage} resizeMode="contain" />
             <TouchableOpacity style={styles.viewerCloseBtn} onPress={() => setViewingImage(null)}>
                 <Text style={{color: 'white', fontWeight: 'bold'}}>Close</Text>
             </TouchableOpacity>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerImageContainer: { height: 250, width: '100%', position: 'relative' },
  headerImage: { width: '100%', height: '100%' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  backBtnAbsolute: { position: 'absolute', top: 50, left: 20, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 20, padding: 8 },
  favBtnAbsolute: { position: 'absolute', top: 50, right: 20, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 20, padding: 8 },
  shopMeta: { position: 'absolute', bottom: 20, left: 20 },
  shopTitle: { fontSize: 28, fontWeight: 'bold', color: 'white' },
  shopAddress: { color: '#cbd5e1', fontSize: 14, marginTop: 4 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginTop: 8 },
  navHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20, borderBottomWidth: 1 },
  navTitle: { fontSize: 18, fontWeight: 'bold' },

  // TABS
  tabs: { flexDirection: 'row', borderRadius: 12, overflow: 'hidden', borderWidth: 1 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabText: { fontWeight: 'bold' },

  sectionTitle: { marginBottom: 16, marginTop: 24, textTransform: 'uppercase', fontSize: 12, letterSpacing: 1, fontWeight: 'bold' },
  
  // --- NEW SERVICE CARD STYLES ---
  serviceCardNew: {
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  serviceNameNew: {
    fontWeight: 'bold', 
    fontSize: 18,
  },
  servicePriceNew: {
    fontWeight: 'bold', 
    fontSize: 16,
  },
  tagDiscountSmall: {
    backgroundColor: '#10b981', 
    paddingHorizontal: 4, 
    paddingVertical: 2, 
    borderRadius: 4,
  },
  addBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // --- NEW COMBO CARD STYLES ---
  comboContainer: {
    borderRadius: 24,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  comboHeader: {
    padding: 20,
    paddingBottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  comboTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  comboMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    flexWrap: 'wrap',
  },
  tagSavings: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: '#e11d48',
    // marginLeft removed for space-between layout
  },
  tagText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  comboFinalPrice: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  comboStrike: {
    fontSize: 12,
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  comboBreakdownCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
  },
  comboBreakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between', // <--- Pushes tag to the right
    marginBottom: 16,
  },
  comboBreakdownTitle: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  comboItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  dashedDivider: {
    height: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 1,
    marginBottom: 16,
  },
  comboCalcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  comboBookBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  comboBookBtnText: {
    fontWeight: 'bold',
    fontSize: 14,
  },

  // --- NEW STEP 3 STYLES (RECEIPT & PAYMENT) ---
  receiptCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    marginBottom: 12,
  },
  receiptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  receiptText: {
    fontSize: 14,
  },
  receiptItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  receiptRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    gap: 12,
  },
  payCard: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 14, minHeight: 64 },
  payDivider: { height: StyleSheet.hairlineWidth, marginLeft: 54 },
  payTitle: { fontWeight: '600', fontSize: 16 },
  paySub: { fontSize: 13, marginTop: 2 },
  soonTag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  soonText: { fontSize: 12, fontWeight: '600' },
  policy: { fontSize: 13, lineHeight: 19, marginTop: 16, paddingHorizontal: 4 },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10b981',
  },

  // --- EXISTING WIZARD STYLES ---
  barberChip: { width: 100, padding: 12, borderRadius: 12, marginRight: 12, alignItems: 'center', borderWidth: 1 },
  avatarCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  barberName: { fontSize: 12, fontWeight: '600' },
  dateChip: { width: 60, height: 70, borderRadius: 12, marginRight: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  dayText: { fontSize: 12, textTransform: 'uppercase' },
  dateText: { fontSize: 20, fontWeight: 'bold', marginTop: 4 },
  slotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slotChip: { width: '30%', paddingVertical: 12, borderRadius: 8, alignItems: 'center', borderWidth: 1 },
  slotText: { fontSize: 14, fontWeight: '500' },
  divider: { height: 1, marginVertical: 16 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  footerPrice: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  footerTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  footerSub: { fontSize: 13, marginTop: 2 },
  nextBtn: { minHeight: 50, paddingHorizontal: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  confirmBtn: { minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  nextBtnText: { fontWeight: '700', fontSize: 16 },
  toggleContainer: { flexDirection: 'row', padding: 4, borderRadius: 12, marginBottom: 24, borderWidth: 1 },
  toggleBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  toggleText: { fontWeight: 'bold', fontSize: 14 },
  earliestCard: { padding: 20, borderRadius: 12, borderWidth: 1, marginBottom: 24 },
  reviewCard: { padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 12 },

  // GALLERY
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  galleryItem: { width: '48%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', borderWidth: 1 },
  galleryImage: { width: '100%', height: '100%', resizeMode: 'cover' },

  fullScreenViewer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  viewerCloseArea: { ...StyleSheet.absoluteFillObject },
  viewerImage: { width: '100%', height: '80%' },
  viewerCloseBtn: { position: 'absolute', top: 50, right: 20, padding: 10, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8 },
});
