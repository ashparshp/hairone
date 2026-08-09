import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, ScrollView, Alert, Modal, TextInput, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { getMyShopId } from '../../utils/shop';
import {
  OwnerCard,
  OwnerScreen,
  OwnerScreenHeader,
  ownerStyles,
} from '../../components/owner/OwnerUI';
import { format } from 'date-fns';
import { TrendingUp, TrendingDown, Clock, X } from 'lucide-react-native';

export default function ShopRevenueStats() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'overview' | 'settlements'>('overview');

  return (
    <OwnerScreen>
      <OwnerScreenHeader
        title="Revenue"
        subtitle="Earnings & settlements"
        onBack={() => router.back()}
      />

      <View style={[styles.tabs, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'overview' && { backgroundColor: colors.card }]}
            onPress={() => setActiveTab('overview')}
          >
              <Text style={[styles.tabText, {color: activeTab === 'overview' ? colors.text : colors.textMuted}]}>Overview</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'settlements' && { backgroundColor: colors.card }]}
            onPress={() => setActiveTab('settlements')}
          >
              <Text style={[styles.tabText, {color: activeTab === 'settlements' ? colors.text : colors.textMuted}]}>Settlements</Text>
          </TouchableOpacity>
      </View>

      {activeTab === 'overview' ? <RevenueOverview /> : <SettlementsList />}
    </OwnerScreen>
  );
}

function RevenueOverview() {
    const { colors } = useTheme();
    const { user } = useAuth();
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (getMyShopId(user)) fetchStats();
    }, [user]);

    const fetchStats = async () => {
        try {
            const shopId = getMyShopId(user);
            if (!shopId) return;

            // Fetch summary using existing shop routes if available
            // Fallback to basic pending stats from finance
            const res = await api.get(`/shops/${shopId}/finance/summary`);
            setStats(res.data);
        } catch (e) {
            console.log(e);
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <ActivityIndicator color={colors.tint} style={{marginTop: 50}} />;

    return (
        <ScrollView style={{flex: 1}} contentContainerStyle={ownerStyles.screenPadding}>
            <OwnerCard style={{ marginBottom: 12 }}>
                 <Text style={{color: colors.textMuted, fontSize: 13}}>Total earnings</Text>
                 <Text style={{color: colors.text, fontSize: 34, fontWeight: '800', marginTop: 4}}>₹{(stats?.totalEarnings || 0).toFixed(2)}</Text>
            </OwnerCard>

            <View style={{flexDirection: 'row', gap: 12}}>
                 <OwnerCard style={{ flex: 1 }}>
                     <Text style={{color: colors.textMuted, fontSize: 12}}>Pending payouts</Text>
                     <Text style={{color: colors.statusSuccess, fontSize: 22, fontWeight: '800', marginTop: 4}}>₹{(stats?.details?.pendingPayout || 0).toFixed(2)}</Text>
                 </OwnerCard>
                 <OwnerCard style={{ flex: 1 }}>
                     <Text style={{color: colors.textMuted, fontSize: 12}}>Pending dues</Text>
                     <Text style={{color: colors.statusDanger, fontSize: 22, fontWeight: '800', marginTop: 4}}>₹{(stats?.details?.pendingDues || 0).toFixed(2)}</Text>
                 </OwnerCard>
            </View>
        </ScrollView>
    );
}

function SettlementsList() {
    const { colors } = useTheme();
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedSettlement, setSelectedSettlement] = useState<any>(null);

    const fetchSettlements = async () => {
        setLoading(true);
        try {
            const res = await api.get('/finance/settlements');
            setData(res.data);
        } catch (e) {
            console.log(e);
            Alert.alert("Error", "Failed to fetch settlements.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSettlements();
    }, []);

    const renderItem = ({ item }: { item: any }) => {
        const isPayout = item.type === 'PAYOUT'; // Admin pays Shop
        const isCollection = item.type === 'COLLECTION'; // Shop pays Admin
        const isCompleted = item.status === 'COMPLETED';
        const isPending = item.status.includes('PENDING');

        // Color Logic
        // Payout (Incoming): Green
        // Collection (Outgoing): Red
        const amountColor = isPayout ? '#10b981' : '#ef4444';
        const icon = isPayout ? <TrendingUp size={20} color={amountColor} /> : <TrendingDown size={20} color={amountColor} />;

        return (
            <TouchableOpacity
                style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}
                onPress={() => setSelectedSettlement(item)}
            >
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                    <View style={{width: 40, height: 40, borderRadius: 20, backgroundColor: isPayout ? '#d1fae5' : '#fee2e2', alignItems: 'center', justifyContent: 'center'}}>
                        {icon}
                    </View>
                    <View style={{flex: 1}}>
                        <Text style={{color: colors.text, fontWeight: 'bold', fontSize: 16}}>{format(new Date(item.createdAt), 'dd MMM yyyy')}</Text>
                        <Text style={{color: colors.textMuted, fontSize: 12}}>{item.status.replace('_', ' ')}</Text>
                    </View>
                    <View style={{alignItems: 'flex-end'}}>
                        <Text style={{color: amountColor, fontWeight: 'bold', fontSize: 16}}>
                            {isPayout ? '+' : '-'} ₹{item.amount.toFixed(2)}
                        </Text>
                        {isPending && isCollection && (
                             <View style={{backgroundColor: '#ef4444', paddingHorizontal: 6, borderRadius: 4, marginTop: 4}}>
                                 <Text style={{color: 'white', fontSize: 10, fontWeight: 'bold'}}>PAY NOW</Text>
                             </View>
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <>
            {loading ? (
                <ActivityIndicator size="large" color={colors.tint} style={{marginTop: 50}} />
            ) : (
                <FlatList
                    data={data}
                    renderItem={renderItem}
                    keyExtractor={(item: any) => item._id}
                    contentContainerStyle={{paddingBottom: 20}}
                    ListEmptyComponent={
                        <View style={{alignItems: 'center', marginTop: 50}}>
                            <Clock size={48} color={colors.textMuted} />
                            <Text style={{color: colors.textMuted, marginTop: 12}}>No settlement history found.</Text>
                        </View>
                    }
                />
            )}

            {selectedSettlement && (
                <SettlementDetailModal
                    settlement={selectedSettlement}
                    visible={!!selectedSettlement}
                    onClose={() => { setSelectedSettlement(null); fetchSettlements(); }}
                />
            )}
        </>
    );
}

function SettlementDetailModal({ settlement, visible, onClose }: { settlement: any, visible: boolean, onClose: () => void }) {
    const { colors } = useTheme();
    const [processing, setProcessing] = useState(false);
    const [details, setDetails] = useState<any>(null);
    const [loadingDetails, setLoadingDetails] = useState(true);
    const [showRefModal, setShowRefModal] = useState(false);
    const [transferRef, setTransferRef] = useState('');

    const isCollection = settlement.type === 'COLLECTION';
    const isPending =
      settlement.status.includes('PENDING') ||
      settlement.status === 'PAYMENT_SUBMITTED';
    const canSubmitPayment =
      isCollection &&
      (settlement.status.includes('PENDING') || settlement.status === 'GENERATED');

    useEffect(() => {
        if (visible) fetchDetails();
    }, [visible]);

    const fetchDetails = async () => {
        try {
            const res = await api.get(`/finance/settlements/${settlement._id}`);
            setDetails(res.data);
        } catch (e) {
            console.log("Failed to fetch details", e);
        } finally {
            setLoadingDetails(false);
        }
    };

    const submitPayment = async (reference: string) => {
        const trimmed = reference.trim();
        if (trimmed.length < 4) {
            Alert.alert("Reference required", "Enter your bank/UPI transfer reference (at least 4 characters).");
            return;
        }
        setProcessing(true);
        try {
            const res = await api.post(`/finance/settlements/${settlement._id}/pay`, {
                reference: trimmed,
            });
            setShowRefModal(false);
            setTransferRef('');
            Alert.alert(
                "Submitted",
                res.data?.message || "Payment marked as submitted. Admin will confirm after verification.",
            );
            onClose();
        } catch (e: any) {
            Alert.alert("Error", e.response?.data?.message || "Failed to record payment.");
        } finally {
            setProcessing(false);
        }
    };

    const handlePay = () => {
        if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
            Alert.prompt(
                "Transfer reference",
                "Enter your bank/UPI transfer reference",
                [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Submit",
                        onPress: (value?: string) => {
                            if (value != null) submitPayment(value);
                        },
                    },
                ],
                "plain-text",
            );
            return;
        }
        setTransferRef('');
        setShowRefModal(true);
    };

    // --- Calculation Logic ---
    let totalOnlineRevenue = 0;
    let totalCashCommission = 0;

    if (details && details.bookings) {
        details.bookings.forEach((b: any) => {
            if (b.amountCollectedBy === 'ADMIN') {
                totalOnlineRevenue += (b.barberNetRevenue || 0);
            } else {
                totalCashCommission += (b.adminNetRevenue || 0);
            }
        });
    }

    return (
         <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
            <View style={[styles.modalContainer, {backgroundColor: colors.background}]}>
                 <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, {color: colors.text}]}>Settlement Details</Text>
                    <TouchableOpacity onPress={onClose} style={{padding: 4}}>
                        <X size={24} color={colors.text} />
                    </TouchableOpacity>
                </View>

                <ScrollView style={{flex: 1}} contentContainerStyle={{paddingBottom: 40}}>
                    <View style={{alignItems: 'center', paddingVertical: 20}}>
                         <Text style={{color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1}}>{settlement.type}</Text>
                         <Text style={{color: colors.text, fontSize: 40, fontWeight: 'bold', marginVertical: 10}}>₹{settlement.amount.toFixed(2)}</Text>

                         <View style={{backgroundColor: colors.card, padding: 16, borderRadius: 12, width: '100%', marginTop: 20}}>
                             <Text style={{color: colors.textMuted, marginBottom: 4}}>Status</Text>
                             <Text style={{color: colors.text, fontWeight: 'bold', fontSize: 16, marginBottom: 16}}>{settlement.status.replace('_', ' ')}</Text>

                             <Text style={{color: colors.textMuted, marginBottom: 4}}>Date</Text>
                             <Text style={{color: colors.text, fontWeight: 'bold', fontSize: 16}}>{format(new Date(settlement.createdAt), 'dd MMM yyyy, hh:mm a')}</Text>

                             {!loadingDetails && details && (
                                <View style={{marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: colors.border}}>
                                    <Text style={{color: colors.text, fontWeight: 'bold', marginBottom: 8}}>Calculation Summary:</Text>
                                    <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4}}>
                                        <Text style={{color: colors.textMuted}}>Online Revenue (Held by Admin)</Text>
                                        <Text style={{color: '#10b981'}}>+₹{totalOnlineRevenue.toFixed(2)}</Text>
                                    </View>
                                    <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8}}>
                                        <Text style={{color: colors.textMuted}}>Cash Commission (Owed to Admin)</Text>
                                        <Text style={{color: '#ef4444'}}>-₹{totalCashCommission.toFixed(2)}</Text>
                                    </View>
                                    <View style={{flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.border, paddingTop: 4}}>
                                        <Text style={{color: colors.text, fontWeight: 'bold'}}>Net Settlement</Text>
                                        <Text style={{color: colors.text, fontWeight: 'bold'}}>
                                            {totalOnlineRevenue - totalCashCommission >= 0 ? '+' : '-'}₹{Math.abs(totalOnlineRevenue - totalCashCommission).toFixed(2)}
                                        </Text>
                                    </View>
                                </View>
                             )}
                         </View>

                         {canSubmitPayment && (
                             <TouchableOpacity
                                style={{marginTop: 20, backgroundColor: colors.statusDanger, paddingVertical: 16, width: '100%', borderRadius: 12, alignItems: 'center'}}
                                onPress={handlePay}
                                disabled={processing}
                             >
                                 {processing ? <ActivityIndicator color="white" /> : <Text style={{color: 'white', fontWeight: '600', fontSize: 16}}>Submit transfer reference</Text>}
                             </TouchableOpacity>
                         )}
                         {isCollection && settlement.status === 'PAYMENT_SUBMITTED' && (
                             <Text style={{ color: colors.textMuted, marginTop: 16, textAlign: 'center' }}>
                               Transfer submitted — waiting for admin confirmation.
                             </Text>
                         )}
                    </View>

                    <Text style={{color: colors.textMuted, fontWeight:'bold', marginBottom: 12, marginTop: 10}}>INCLUDED BOOKINGS</Text>

                    {loadingDetails ? (
                        <ActivityIndicator color={colors.tint} />
                    ) : details?.bookings ? (
                        details.bookings.map((b: any, i: number) => (
                             <View key={i} style={{padding: 12, borderBottomWidth: 1, borderColor: colors.border}}>
                                <View style={{flexDirection:'row', justifyContent:'space-between'}}>
                                    <Text style={{color: colors.text, fontWeight:'bold'}}>{format(new Date(b.date), 'dd MMM')} • {b.startTime}</Text>
                                    <Text style={{color: colors.text}}>₹{b.finalPrice}</Text>
                                </View>
                                <Text style={{color: colors.textMuted, fontSize: 12, marginTop: 2}}>{b.serviceNames?.join(', ')}</Text>
                             </View>
                        ))
                    ) : (
                        <Text style={{color: colors.textMuted, textAlign:'center'}}>No booking details found.</Text>
                    )}
                </ScrollView>

                <Modal visible={showRefModal} transparent animationType="fade">
                    <View style={styles.refOverlay}>
                        <View style={[styles.refCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                            <Text style={[styles.refTitle, { color: colors.text }]}>Transfer reference</Text>
                            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 12 }}>
                                Enter your bank/UPI transfer reference
                            </Text>
                            <TextInput
                                value={transferRef}
                                onChangeText={setTransferRef}
                                placeholder="e.g. UPI/REF1234"
                                placeholderTextColor={colors.textMuted}
                                autoCapitalize="characters"
                                style={[
                                    styles.refInput,
                                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                                ]}
                            />
                            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                                <TouchableOpacity
                                    style={[styles.refBtn, { backgroundColor: colors.surfaceSoft, borderColor: colors.border, borderWidth: 1 }]}
                                    onPress={() => { setShowRefModal(false); setTransferRef(''); }}
                                    disabled={processing}
                                >
                                    <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.refBtn, { backgroundColor: '#ef4444' }]}
                                    onPress={() => submitPayment(transferRef)}
                                    disabled={processing}
                                >
                                    {processing ? (
                                        <ActivityIndicator color="white" />
                                    ) : (
                                        <Text style={{ color: 'white', fontWeight: '700' }}>Submit</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </View>
         </Modal>
    );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabText: { fontWeight: '700', fontSize: 13 },

  card: { padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 12 },

  modalContainer: { flex: 1, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, marginTop: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold' },

  refOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  refCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  refTitle: { fontSize: 18, fontWeight: '700', marginBottom: 6 },
  refInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  refBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
});
