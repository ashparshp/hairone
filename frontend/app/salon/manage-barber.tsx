import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Switch, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { FadeInView } from '../../components/AnimatedViews';
import { OwnerFormScroll } from '../../components/owner/OwnerUI';
import api from '../../services/api';
import { getIndiaDay, parseDay } from '../../utils/date';
import { getMyShopId } from '../../utils/shop';
import { ChevronLeft, Trash2, Calendar } from 'lucide-react-native';

// A weekday follows the default hours and breaks until the owner gives it its
// own. Both servers want every day filled in, so that happens on save and is
// undone on load.
const sameBreaks = (a: any[] = [], b: any[] = []) =>
  a.length === b.length &&
  a.every((x, i) => x.startTime === b[i].startTime && x.endTime === b[i].endTime);

const withoutDefaults = (day: any, barber: any) => {
  const sameHours = day.startHour === barber.startHour && day.endHour === barber.endHour;
  return {
    ...day,
    startHour: sameHours ? '' : day.startHour,
    endHour: sameHours ? '' : day.endHour,
    breaks: sameBreaks(day.breaks, barber.breaks) ? [] : day.breaks || [],
  };
};

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function ManageBarberScreen() {
  const router = useRouter();
  const { barberId } = useLocalSearchParams(); 
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const { showToast } = useToast();
  const shopId = getMyShopId(user);

  const [name, setName] = useState('');
  const [startHour, setStartHour] = useState('10:00');
  const [endHour, setEndHour] = useState('20:00');
  const [breaks, setBreaks] = useState([{ startTime: '13:00', endTime: '14:00', title: 'Lunch' }]);
  
  // New State
  const [weeklySchedule, setWeeklySchedule] = useState<any[]>(
    DAYS.map(day => ({ day, isOpen: true, startHour: '', endHour: '', breaks: [] }))
  );
  const [specialHours, setSpecialHours] = useState<any[]>([]);

  // Modals
  const [showSpecialModal, setShowSpecialModal] = useState(false);
  const [newSpecialDate, setNewSpecialDate] = useState('');
  const [newSpecialStart, setNewSpecialStart] = useState('');
  const [newSpecialEnd, setNewSpecialEnd] = useState('');
  const [newSpecialOpen, setNewSpecialOpen] = useState(true);
  // Shown inside the window: a toast would be hidden behind it.
  const [specialError, setSpecialError] = useState('');

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(!!barberId);

  useEffect(() => {
    let left = false;
    if (barberId && shopId) {
      api.get(`/shops/${shopId}`).then(res => {
        if (left) return;
        const barber = res.data.barbers.find((b: any) => b._id === barberId);
        if (barber) {
          setName(barber.name);
          setStartHour(barber.startHour);
          setEndHour(barber.endHour);
          setBreaks(barber.breaks || []);

          // Hydrate Weekly
          if (barber.weeklySchedule && barber.weeklySchedule.length > 0) {
            const merged = DAYS.map(day => {
                const found = barber.weeklySchedule.find((w: any) => w.day === day);
                return found ? withoutDefaults(found, barber) : { day, isOpen: true, startHour: '', endHour: '', breaks: [] };
            });
            setWeeklySchedule(merged);
          }

          setSpecialHours(barber.specialHours || []);
        }
        setFetching(false);
      }).catch(() => {
        if (left) return;
        showToast("Could not load this barber. Please try again.", "error");
        router.back();
      });
    } else {
        setFetching(false);
    }
    return () => { left = true; };
  }, [barberId, shopId]);

  const handleSave = async () => {
    setLoading(true);
    try {
      if (!shopId) {
         showToast("Shop ID missing", "error");
         return;
      }

      // Ensure weekly schedule has defaults if empty
      const sanitizedWeekly = weeklySchedule.map(w => ({
          ...w,
          startHour: w.startHour || startHour,
          endHour: w.endHour || endHour,
          breaks: w.breaks?.length ? w.breaks : breaks
      }));

      const payload = {
        name,
        startHour,
        endHour,
        breaks,
        weeklySchedule: sanitizedWeekly,
        specialHours,
        isAvailable: true
      };
      
      if (barberId) {
        await api.put(`/shops/barbers/${barberId}`, payload);
        showToast("Barber schedule updated!", "success");
      } else {
        await api.post('/shops/barbers', { ...payload, shopId });
        showToast("New barber added!", "success");
      }
      router.back();
    } catch (e: any) {
      showToast(e.response?.data?.message || "Failed to save details.", "error");
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const updateBreak = (index: number, field: string, value: string) => {
    const newBreaks = [...breaks];
    // @ts-ignore
    newBreaks[index][field] = value;
    setBreaks(newBreaks);
  };

  const addBreak = () => {
    setBreaks([...breaks, { startTime: '15:00', endTime: '15:30', title: 'Break' }]);
  };

  const removeBreak = (index: number) => {
    setBreaks(breaks.filter((_, i) => i !== index));
  };

  // Weekly Schedule Logic
  const updateWeeklyDay = (index: number, field: string, value: any) => {
     const updated = [...weeklySchedule];
     updated[index] = { ...updated[index], [field]: value };
     setWeeklySchedule(updated);
  };

  // Special Hours Logic
  const addSpecialDate = () => {
      const date = newSpecialDate.trim();
      if (date.length !== 10 || !parseDay(date)) {
          setSpecialError(`Enter the date like ${getIndiaDay(1)}`);
          return;
      }
      setSpecialHours([...specialHours, {
          date,
          isOpen: newSpecialOpen,
          startHour: newSpecialStart || startHour,
          endHour: newSpecialEnd || endHour
      }]);
      closeSpecial();
  };

  const closeSpecial = () => {
      setShowSpecialModal(false);
      setNewSpecialDate('');
      setSpecialError('');
  };

  const removeSpecialDate = (idx: number) => {
      setSpecialHours(specialHours.filter((_, i) => i !== idx));
  };

  if (fetching) return <View style={[styles.centerLoading, {backgroundColor: colors.background}]}><ActivityIndicator color={colors.tint} /></View>;

  return (
    <View style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={{flexDirection:'row', alignItems:'center', marginBottom: 20}}>
          <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={[styles.iconBtn, {backgroundColor: colors.card}]}>
            <ChevronLeft size={24} color={colors.text}/>
          </TouchableOpacity>
          <Text style={[styles.heading2, {color: colors.text, marginLeft: 16}]}>{barberId ? 'Edit Barber' : 'Add Barber'}</Text>
      </View>

      <OwnerFormScroll contentContainerStyle={{paddingBottom: 40}}>
        {/* Name */}
        <FadeInView>
        <View style={styles.section}>
          <Text style={[styles.label, {color: colors.text}]}>Barber Name</Text>
          <TextInput
              style={[styles.input, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border}]}
              value={name}
              onChangeText={setName}
              placeholder="John Doe"
              placeholderTextColor={colors.textMuted}
          />
        </View>
        </FadeInView>

        {/* Standard Hours */}
        <FadeInView delay={100}>
        <View style={styles.section}>
          <Text style={[styles.label, {color: colors.text}]}>Default Working Hours</Text>
          <View style={{flexDirection: 'row', gap: 10}}>
            <View style={{flex:1}}>
                <Text style={[styles.subLabel, {color: colors.textMuted}]}>Start</Text>
                <TextInput
                    style={[styles.input, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border}]}
                    value={startHour}
                    onChangeText={setStartHour}
                    placeholder="10:00"
                    placeholderTextColor={colors.textMuted}
                />
            </View>
            <View style={{flex:1}}>
                <Text style={[styles.subLabel, {color: colors.textMuted}]}>End</Text>
                <TextInput
                    style={[styles.input, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border}]}
                    value={endHour}
                    onChangeText={setEndHour}
                    placeholder="20:00"
                    placeholderTextColor={colors.textMuted}
                />
            </View>
          </View>
        </View>
        </FadeInView>

        {/* Breaks */}
        <FadeInView delay={200}>
        <View style={styles.section}>
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: 10}}>
             <Text style={[styles.label, {color: colors.text}]}>Daily Breaks</Text>
             <TouchableOpacity onPress={addBreak}><Text style={{color: colors.tint, fontWeight:'bold'}}>+ Add Break</Text></TouchableOpacity>
          </View>
          {breaks.map((br, index) => (
            <View key={index} style={styles.breakRow}>
               <TextInput style={[styles.inputSmall, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border, flex: 1, minWidth: 0}]} accessibilityLabel="Break name" value={br.title} onChangeText={(t) => updateBreak(index, 'title', t)} placeholder="Title" placeholderTextColor={colors.textMuted}/>
               <TextInput style={[styles.inputSmall, styles.breakTime, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border}]} maxFontSizeMultiplier={1.4} accessibilityLabel="Break starts" value={br.startTime} onChangeText={(t) => updateBreak(index, 'startTime', t)} placeholder="13:00" placeholderTextColor={colors.textMuted}/>
               <Text style={{color: colors.text}}>-</Text>
               <TextInput style={[styles.inputSmall, styles.breakTime, {backgroundColor: colors.card, color: colors.text, borderColor: colors.border}]} maxFontSizeMultiplier={1.4} accessibilityLabel="Break ends" value={br.endTime} onChangeText={(t) => updateBreak(index, 'endTime', t)} placeholder="14:00" placeholderTextColor={colors.textMuted}/>
               <TouchableOpacity onPress={() => removeBreak(index)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${br.title || 'break'}`}><Trash2 size={20} color="#ef4444" /></TouchableOpacity>
            </View>
          ))}
        </View>
        </FadeInView>

        {/* Weekly Schedule */}
        <FadeInView delay={300}>
        <View style={styles.section}>
            <Text style={[styles.label, {color: colors.text}]}>Weekly Schedule</Text>
            <Text style={[styles.subLabel, {color: colors.textMuted}]}>Leave a day empty to use the default hours.</Text>
            <View style={[styles.card, {backgroundColor: colors.card, borderColor: colors.border}]}>
                {weeklySchedule.map((day, index) => (
                    <View key={day.day} style={[styles.weekRow, {borderBottomColor: theme === 'dark' ? '#1e293b' : '#e2e8f0'}]}>
                        <View style={{minWidth: 100}}>
                            <Text style={{color: colors.text, fontWeight:'bold'}}>{day.day}</Text>
                        </View>
                        <Switch
                           value={day.isOpen}
                           accessibilityLabel={`Open on ${day.day}`}
                           onValueChange={(val) => updateWeeklyDay(index, 'isOpen', val)}
                           trackColor={{false: colors.border, true: colors.tint}}
                        />
                        {day.isOpen ? (
                             <View style={{flexDirection:'row', alignItems: 'center', gap: 6, flexGrow: 1, justifyContent:'flex-end'}}>
                                 <TextInput
                                   style={[styles.tinyInput, {backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc', color: colors.text, borderColor: colors.border}]}
                                   maxFontSizeMultiplier={1.4}
                                   accessibilityLabel={`${day.day} opens`}
                                   value={day.startHour}
                                   onChangeText={(t) => updateWeeklyDay(index, 'startHour', t)}
                                   placeholder={startHour}
                                   placeholderTextColor={colors.textMuted}
                                 />
                                 <Text style={{color: colors.textMuted}}>-</Text>
                                 <TextInput
                                   style={[styles.tinyInput, {backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc', color: colors.text, borderColor: colors.border}]}
                                   maxFontSizeMultiplier={1.4}
                                   accessibilityLabel={`${day.day} closes`}
                                   value={day.endHour}
                                   onChangeText={(t) => updateWeeklyDay(index, 'endHour', t)}
                                   placeholder={endHour}
                                   placeholderTextColor={colors.textMuted}
                                 />
                             </View>
                        ) : (
                            <Text style={{color: '#ef4444', marginLeft: 'auto', fontSize: 12}}>CLOSED</Text>
                        )}
                    </View>
                ))}
            </View>
        </View>
        </FadeInView>

        {/* Special Hours */}
        <FadeInView delay={400}>
        <View style={styles.section}>
            <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom: 10}}>
                 <Text style={[styles.label, {color: colors.text}]}>Special Dates / Holidays</Text>
                 <TouchableOpacity onPress={() => setShowSpecialModal(true)}><Text style={{color: colors.tint, fontWeight:'bold'}}>+ Add Override</Text></TouchableOpacity>
            </View>

            {specialHours.length === 0 && <Text style={{color: colors.textMuted, fontStyle:'italic'}}>No special hours set.</Text>}

            {specialHours.map((sh, idx) => (
                <View key={idx} style={[styles.specialRow, {backgroundColor: colors.card, borderColor: colors.border}]}>
                    <View>
                        <View style={{flexDirection:'row', alignItems:'center', gap: 6}}>
                            <Calendar size={14} color={colors.tint} />
                            <Text style={{color: colors.text, fontWeight:'bold'}}>{sh.date}</Text>
                        </View>
                        <Text style={{color: sh.isOpen ? '#10b981' : '#ef4444', fontSize: 12}}>
                            {sh.isOpen ? `${sh.startHour} - ${sh.endHour}` : 'CLOSED'}
                        </Text>
                    </View>
                    <TouchableOpacity onPress={() => removeSpecialDate(idx)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${sh.date}`}>
                        <Trash2 size={18} color="#ef4444" />
                    </TouchableOpacity>
                </View>
            ))}
        </View>
        </FadeInView>

        <TouchableOpacity style={[styles.saveBtn, {backgroundColor: colors.buttonBackground}]} onPress={handleSave} disabled={loading}>
          {loading ? <ActivityIndicator color={colors.buttonText} /> : <Text style={[styles.saveText, {color: colors.buttonText}]}>Save Changes</Text>}
        </TouchableOpacity>
      </OwnerFormScroll>

      {/* Special Date Modal */}
      <Modal visible={showSpecialModal} transparent animationType="slide" onRequestClose={closeSpecial}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBg}>
              <View style={[styles.modalCard, {backgroundColor: colors.card}]}>
                  <Text style={[styles.modalTitle, {color: colors.text}]}>Add Special Date</Text>

                  <Text style={[styles.label, {color: colors.text}]}>Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={[styles.input, {backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc', color: colors.text, borderColor: colors.border}]}
                    value={newSpecialDate}
                    onChangeText={(t) => { setNewSpecialDate(t); setSpecialError(''); }}
                    placeholder={getIndiaDay(1)}
                    placeholderTextColor={colors.textMuted}
                  />

                  <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginVertical: 16}}>
                      <Text style={[styles.label, {color: colors.text}]}>Is Open?</Text>
                      <Switch value={newSpecialOpen} onValueChange={setNewSpecialOpen} accessibilityLabel="Open on this date" />
                  </View>

                  {newSpecialOpen && (
                      <View style={{flexDirection:'row', gap: 10}}>
                          <View style={{flex:1}}>
                             <Text style={[styles.subLabel, {color: colors.textMuted}]}>Start</Text>
                             <TextInput
                                style={[styles.input, {backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc', color: colors.text, borderColor: colors.border}]}
                                value={newSpecialStart}
                                onChangeText={setNewSpecialStart}
                                placeholder={startHour}
                                placeholderTextColor={colors.textMuted}
                             />
                          </View>
                          <View style={{flex:1}}>
                             <Text style={[styles.subLabel, {color: colors.textMuted}]}>End</Text>
                             <TextInput
                                style={[styles.input, {backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc', color: colors.text, borderColor: colors.border}]}
                                value={newSpecialEnd}
                                onChangeText={setNewSpecialEnd}
                                placeholder={endHour}
                                placeholderTextColor={colors.textMuted}
                             />
                          </View>
                      </View>
                  )}

                  {specialError ? (
                      <Text style={{color: colors.statusDanger, fontWeight: '600', marginTop: 12}}>{specialError}</Text>
                  ) : null}

                  <View style={{flexDirection:'row', gap: 10, marginTop: 20}}>
                      <TouchableOpacity style={[styles.modalBtn, {backgroundColor:'#334155'}]} onPress={closeSpecial}>
                          <Text style={{color:'white'}}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.modalBtn, {backgroundColor: colors.buttonBackground}]} onPress={addSpecialDate}>
                          <Text style={{color: colors.buttonText, fontWeight:'bold'}}>Add</Text>
                      </TouchableOpacity>
                  </View>
              </View>
          </KeyboardAvoidingView>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60 },
  centerLoading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heading2: { fontSize: 20, fontWeight: 'bold' },
  section: { marginBottom: 24 },
  label: { fontWeight: 'bold', marginBottom: 8 },
  subLabel: { fontSize: 12, marginBottom: 4 },
  input: { padding: 16, borderRadius: 12, borderWidth: 1 },

  breakRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  inputSmall: { padding: 12, borderRadius: 8, borderWidth: 1, textAlign:'center' },

  breakTime: { width: 72 },

  card: { padding: 16, borderRadius: 12, borderWidth: 1 },
  // The hours move under the day when they do not fit beside it.
  weekRow: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, alignItems: 'center', marginBottom: 12, borderBottomWidth: 1, paddingBottom: 8 },
  tinyInput: { padding: 8, borderRadius: 6, borderWidth: 1, width: 64, textAlign: 'center', fontSize: 12 },

  specialRow: { flexDirection: 'row', justifyContent:'space-between', alignItems:'center', padding: 12, borderRadius: 8, marginBottom: 8, borderWidth: 1 },

  saveBtn: { padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  saveText: { fontWeight: 'bold', fontSize: 16 },

  // Modal
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent:'center', padding: 20 },
  modalCard: { padding: 20, borderRadius: 16 },
  modalTitle: { fontSize: 20, fontWeight:'bold', marginBottom: 20 },
  modalBtn: { flex: 1, padding: 16, borderRadius: 12, alignItems:'center' }
});
