import React, { useEffect, useRef, useState } from 'react';
import { type ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { FormPage } from '../../components/shop/FormPage';
import { EditRow } from '../../components/shop/FormRows';
import { FormSheet } from '../../components/shop/FormSheet';
import { MonthPicker } from '../../components/shop/MonthPicker';
import { TimeFields } from '../../components/shop/TimeFields';
import { getTimeProblem, readTime } from '../../components/shop/time';
import { Button, Field, Group, ListSkeleton, Row, Section, SwitchRow } from '../../components/ui/Kit';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/adminDisplay';
import { formatBookingDay } from '../../utils/bookingDisplay';
import { getMyShopId } from '../../utils/shop';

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

// Spaces that do not break keep the two times on one line.
const showHours = (start: string, end: string) => `${start}\u00a0–\u00a0${end}`;

const replaceAt = (list: any[], index: number, item: any) =>
  index < list.length ? list.map((old, i) => (i === index ? item : old)) : [...list, item];

/** What the sheet is open for. An index past the end of a list adds a new entry. */
type Edit = {
  kind: 'break' | 'day' | 'special';
  index: number;
  title: string;
  date: string;
  isOpen: boolean;
  start: string;
  end: string;
};

const NO_EDIT: Edit = { kind: 'break', index: 0, title: '', date: '', isOpen: true, start: '', end: '' };

export default function ManageBarberScreen() {
  const router = useRouter();
  const { barberId } = useLocalSearchParams();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const shopId = getMyShopId(user);

  const [name, setName] = useState('');
  const [startHour, setStartHour] = useState('10:00');
  const [endHour, setEndHour] = useState('20:00');
  const [breaks, setBreaks] = useState<any[]>([{ startTime: '13:00', endTime: '14:00', title: 'Lunch' }]);
  const [weeklySchedule, setWeeklySchedule] = useState<any[]>(
    DAYS.map(day => ({ day, isOpen: true, startHour: '', endHour: '', breaks: [] }))
  );
  const [specialHours, setSpecialHours] = useState<any[]>([]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [edit, setEdit] = useState<Edit>(NO_EDIT);
  const [sheetTried, setSheetTried] = useState(false);

  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(!!barberId);
  const [saved, setSaved] = useState(false);
  const scroll = useRef<ScrollView>(null);

  // The form as it was loaded, to see whether anything was changed.
  const values = JSON.stringify([name, startHour, endHour, breaks, weeklySchedule, specialHours]);
  const [loaded, setLoaded] = useState('');
  if (!fetching && !loaded) setLoaded(values);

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
          if (barber.weeklySchedule && barber.weeklySchedule.length > 0) {
            setWeeklySchedule(DAYS.map(day => {
              const found = barber.weeklySchedule.find((w: any) => w.day === day);
              return found ? withoutDefaults(found, barber) : { day, isOpen: true, startHour: '', endHour: '', breaks: [] };
            }));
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

  // Only after a render, when nothing is unsaved any more.
  useEffect(() => {
    if (saved) router.back();
  }, [saved, router]);

  const usualStart = readTime(startHour);
  const usualEnd = readTime(endHour);

  const handleSave = async () => {
    setTried(true);
    if (!shopId) return showToast("Shop ID missing", "error");
    if (!name.trim() || !usualStart || !usualEnd) {
      scroll.current?.scrollTo({ y: 0 });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        startHour: usualStart,
        endHour: usualEnd,
        breaks,
        weeklySchedule: weeklySchedule.map(w => ({
          ...w,
          startHour: w.startHour || usualStart,
          endHour: w.endHour || usualEnd,
          breaks: w.breaks?.length ? w.breaks : breaks
        })),
        specialHours,
        isAvailable: true
      };

      if (barberId) {
        await api.put(`/shops/barbers/${barberId}`, payload);
        showToast("Barber updated", "success");
      } else {
        await api.post('/shops/barbers', { ...payload, shopId });
        showToast("New barber added", "success");
      }
      setSaved(true);
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to save details."), "error");
      console.log(e);
    } finally {
      setSaving(false);
    }
  };

  const openSheet = (values: Partial<Edit>) => {
    setEdit({ ...NO_EDIT, ...values });
    setSheetTried(false);
    setSheetOpen(true);
  };

  const changeEdit = (values: Partial<Edit>) => setEdit(current => ({ ...current, ...values }));

  const editBreak = (index: number) => {
    const br = breaks[index] || { startTime: '15:00', endTime: '15:30', title: 'Break' };
    openSheet({ kind: 'break', index, title: br.title || '', start: br.startTime, end: br.endTime });
  };

  const editDay = (index: number) => {
    const day = weeklySchedule[index];
    openSheet({ kind: 'day', index, start: day.startHour || startHour, end: day.endHour || endHour });
  };

  const editSpecial = (index: number) => {
    const day = specialHours[index];
    openSheet(day
      ? { kind: 'special', index, date: day.date, isOpen: day.isOpen, start: day.startHour, end: day.endHour }
      : { kind: 'special', index, isOpen: false, start: startHour, end: endHour });
  };

  const setDayOpen = (index: number, isOpen: boolean) =>
    setWeeklySchedule(replaceAt(weeklySchedule, index, { ...weeklySchedule[index], isOpen }));

  const noDate = edit.kind === 'special' && !edit.date;
  const getEditProblems = (): [string | undefined, string | undefined] => {
    if (!edit.isOpen) return [undefined, undefined];
    // Only a break needs both: a day without its own hours follows the usual ones.
    const optional = edit.kind !== 'break';
    const start = readTime(edit.start);
    const same = start && start === readTime(edit.end);
    return [
      getTimeProblem(edit.start, optional),
      same ? 'Same as the start' : getTimeProblem(edit.end, optional),
    ];
  };
  const editProblems = getEditProblems();

  const confirmSheet = () => {
    setSheetTried(true);
    if (noDate || editProblems.some(Boolean)) return;
    const { kind, index, date, isOpen } = edit;
    const start = readTime(edit.start);
    const end = readTime(edit.end);

    if (kind === 'break') {
      setBreaks(replaceAt(breaks, index, { ...breaks[index], startTime: start, endTime: end, title: edit.title }));
    } else if (kind === 'day') {
      // The usual hours are stored as empty, so the day keeps following them.
      const usual = (start || usualStart) === usualStart && (end || usualEnd) === usualEnd;
      setWeeklySchedule(replaceAt(weeklySchedule, index, {
        ...weeklySchedule[index],
        startHour: usual ? '' : start || '',
        endHour: usual ? '' : end || '',
      }));
    } else {
      setSpecialHours(replaceAt(specialHours, index, {
        ...specialHours[index],
        date,
        isOpen,
        startHour: start || usualStart || startHour,
        endHour: end || usualEnd || endHour,
      }));
    }
    setSheetOpen(false);
  };

  const removeEntry = () => {
    const keep = (_: any, i: number) => i !== edit.index;
    if (edit.kind === 'break') setBreaks(breaks.filter(keep));
    else setSpecialHours(specialHours.filter(keep));
    setSheetOpen(false);
  };

  const title = barberId ? 'Edit barber' : 'Add barber';

  if (fetching) {
    return (
      <FormPage title={title} onBack={() => router.back()}>
        <ListSkeleton />
      </FormPage>
    );
  }

  const isNew = edit.index >= (edit.kind === 'break' ? breaks : specialHours).length;
  const sheetTitle =
    edit.kind === 'day'
      ? `${DAYS[edit.index]} hours`
      : edit.kind === 'break'
        ? isNew ? 'Add break' : 'Edit break'
        : isNew ? 'Add special date' : 'Edit special date';

  return (
    <>
      <FormPage
        title={title}
        onBack={() => router.back()}
        dirty={!saved && !!loaded && values !== loaded}
        scroll={scroll}
        footer={
          <Button label={barberId ? 'Save changes' : 'Add barber'} onPress={handleSave} busy={saving} />
        }
      >
        <View style={styles.fields}>
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Name of the barber"
            maxLength={120}
            error={tried && !name.trim() ? 'Enter the name of the barber' : undefined}
          />
          <TimeFields
            labels={['Starts work', 'Ends work']}
            start={startHour}
            end={endHour}
            onStart={setStartHour}
            onEnd={setEndHour}
            errors={tried ? [getTimeProblem(startHour), getTimeProblem(endHour)] : undefined}
          />
        </View>

        <Section title="Breaks every day" />
        <Group>
          {breaks.map((br, index) => (
            <Row
              key={index}
              title={br.title || 'Break'}
              value={showHours(br.startTime, br.endTime)}
              onPress={() => editBreak(index)}
            />
          ))}
          <Row icon={Plus} title="Add break" onPress={() => editBreak(breaks.length)} chevron={false} />
        </Group>

        <Section title="Week" />
        <Text style={[styles.note, { color: colors.textMuted }]}>
          Tap a day to give it other hours.
        </Text>
        <Group>
          {weeklySchedule.map((day, index) => (
            <EditRow
              key={day.day}
              title={day.day}
              text={day.isOpen ? showHours(day.startHour || startHour, day.endHour || endHour) : 'Closed'}
              on={day.isOpen}
              onToggle={(isOpen) => setDayOpen(index, isOpen)}
              switchLabel={`Open on ${day.day}`}
              onEdit={day.isOpen ? () => editDay(index) : undefined}
            />
          ))}
        </Group>

        <Section title="Holidays and special dates" />
        <Group>
          {specialHours.map((day, index) => (
            <Row
              key={day.date}
              title={formatBookingDay(day.date)}
              value={day.isOpen ? showHours(day.startHour, day.endHour) : 'Closed'}
              onPress={() => editSpecial(index)}
            />
          ))}
          <Row icon={Plus} title="Add date" onPress={() => editSpecial(specialHours.length)} chevron={false} />
        </Group>
      </FormPage>

      <FormSheet
        visible={sheetOpen}
        title={sheetTitle}
        confirmLabel={edit.kind === 'day' || !isNew ? 'Done' : 'Add'}
        error={sheetTried && noDate ? 'Choose a date.' : undefined}
        onConfirm={confirmSheet}
        onClose={() => setSheetOpen(false)}
        remove={
          edit.kind !== 'day' && !isNew
            ? { label: edit.kind === 'break' ? 'Remove break' : 'Remove date', onConfirm: removeEntry }
            : undefined
        }
      >
        {edit.kind === 'break' ? (
          <Field
            label="Name"
            value={edit.title}
            onChangeText={(text) => changeEdit({ title: text })}
            placeholder="Lunch"
          />
        ) : null}
        {edit.kind === 'special' ? (
          <>
            <MonthPicker
              value={edit.date}
              onChange={(date) => changeEdit({ date })}
              taken={specialHours.filter((_, i) => i !== edit.index).map(day => day.date)}
            />
            <Group style={styles.inSheet}>
              <SwitchRow
                title="Open on this date"
                value={edit.isOpen}
                onChange={(isOpen) => changeEdit({ isOpen })}
              />
            </Group>
          </>
        ) : null}
        {edit.isOpen ? (
          <TimeFields
            labels={edit.kind === 'break' ? ['Starts', 'Ends'] : ['Opens', 'Closes']}
            start={edit.start}
            end={edit.end}
            onStart={(start) => changeEdit({ start })}
            onEnd={(end) => changeEdit({ end })}
            hints={edit.kind === 'break' ? ['13:00', '14:00'] : [startHour, endHour]}
            errors={sheetTried ? editProblems : undefined}
          />
        ) : null}
        {edit.kind === 'day' ? (
          <Text style={[styles.sheetNote, { color: colors.textMuted }]}>
            Leave both empty for {showHours(startHour, endHour)}, the usual hours.
          </Text>
        ) : null}
      </FormSheet>
    </>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 18, paddingHorizontal: 20 },
  note: { fontSize: 13, lineHeight: 18, marginTop: -6, marginBottom: 10, marginHorizontal: 20 },
  inSheet: { marginHorizontal: 0, borderRadius: 14 },
  sheetNote: { fontSize: 14, lineHeight: 20 },
});
