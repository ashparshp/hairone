import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  Search,
  X,
} from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";

export const TAB_BAR_SPACE = 116;

export function Screen({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      {children}
    </SafeAreaView>
  );
}

type HeaderProps = {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
};

/** Large title on the tabs, compact title next to a back button elsewhere. */
export function Header({ title, onBack, right }: HeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.header, onBack && styles.headerCompact]}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
      ) : null}
      <Text
        style={[
          onBack ? styles.titleCompact : styles.title,
          { color: colors.text },
        ]}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {right}
    </View>
  );
}

type SegmentsProps<K extends string> = {
  items: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (key: K) => void;
};

export function Segments<K extends string>({
  items,
  value,
  onChange,
}: SegmentsProps<K>) {
  const { colors, theme } = useTheme();
  const track = theme === "dark" ? colors.card : colors.surfaceStrong;
  const thumb = theme === "dark" ? colors.surfaceStrong : colors.card;
  return (
    <View
      style={[styles.segments, { backgroundColor: track }]}
      accessibilityRole="tablist"
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <TouchableOpacity
            key={item.key}
            style={[styles.segment, active && { backgroundColor: thumb }]}
            onPress={() => onChange(item.key)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[
                styles.segmentText,
                { color: active ? colors.text : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {item.label}
              {item.count ? `  ${item.count}` : ""}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

type SearchProps = {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
};

export function SearchBox({ value, onChange, placeholder }: SearchProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.search,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Search size={18} color={colors.textMuted} />
      <TextInput
        style={[styles.searchInput, webNoOutline, { color: colors.text }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      {value ? (
        <TouchableOpacity
          onPress={() => onChange("")}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <X size={18} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Section({ title, right }: { title: string; right?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text
        style={[styles.sectionTitle, { color: colors.text }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {right ? (
        <Text style={[styles.sectionRight, { color: colors.textMuted }]}>
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** One surface that holds related rows, with hairlines between them. */
export function Group({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View
      style={[
        styles.group,
        { backgroundColor: colors.card, borderColor: colors.border },
        style,
      ]}
    >
      {rows.map((row, index) => (
        <View
          key={index}
          style={
            index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.borderSoft,
            }
          }
        >
          {row}
        </View>
      ))}
    </View>
  );
}

export type Tone = "default" | "muted" | "success" | "warning" | "danger";

export const useToneColor = () => {
  const { colors } = useTheme();
  return (tone: Tone = "default") =>
    ({
      default: colors.text,
      muted: colors.textMuted,
      success: colors.statusSuccess,
      warning: colors.statusWarning,
      danger: colors.statusDanger,
    })[tone];
};

export type KitIcon = React.ComponentType<{ size?: number; color?: string }>;

type RowProps = {
  title: string;
  titleTone?: Tone;
  /** A quiet line icon at the start of the row. */
  icon?: KitIcon;
  titleLines?: number;
  subtitle?: string;
  /** Second quiet line, for example who and when. */
  note?: string;
  noteTone?: Tone;
  value?: string;
  valueNote?: string;
  valueNoteTone?: Tone;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
};

export function Row({
  title,
  titleTone = "default",
  icon: Icon,
  titleLines = 2,
  subtitle,
  note,
  noteTone = "muted",
  value,
  valueNote,
  valueNoteTone = "muted",
  left,
  right,
  onPress,
  chevron = Boolean(onPress),
}: RowProps) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const content = (
    <>
      {Icon ? <Icon size={20} color={toneColor(titleTone)} /> : null}
      {left}
      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, { color: toneColor(titleTone) }]}
          numberOfLines={titleLines}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.rowSub, { color: colors.textMuted }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
        {note ? (
          <Text
            style={[styles.rowSub, { color: toneColor(noteTone) }]}
            numberOfLines={3}
          >
            {note}
          </Text>
        ) : null}
      </View>
      {value || valueNote ? (
        <View style={styles.rowValue}>
          {value ? (
            <Text style={[styles.rowAmount, { color: colors.text }]}>
              {value}
            </Text>
          ) : null}
          {valueNote ? (
            <Text style={[styles.rowSub, { color: toneColor(valueNoteTone) }]}>
              {valueNote}
            </Text>
          ) : null}
        </View>
      ) : null}
      {right}
      {chevron ? <ChevronRight size={18} color={colors.iconInactive} /> : null}
    </>
  );

  return onPress ? (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

export function InfoRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.info}>
      <Text
        style={[
          styles.infoLabel,
          { color: strong ? colors.text : colors.textMuted },
          strong && styles.strong,
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.infoValue,
          { color: colors.text },
          strong && styles.strong,
        ]}
        selectable
      >
        {value}
      </Text>
    </View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** outline and dangerOutline sit on the page; plain and dangerPlain on a card. */
  kind?:
    | "primary"
    | "plain"
    | "outline"
    | "danger"
    | "dangerPlain"
    | "dangerOutline";
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  kind = "primary",
  busy,
  disabled,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const look = {
    primary: [colors.buttonBackground, colors.buttonText],
    plain: [colors.surfaceSoft, colors.text],
    outline: [colors.card, colors.text],
    danger: [colors.statusDanger, colors.actionOnDanger],
    dangerPlain: [colors.surfaceSoft, colors.statusDanger],
    dangerOutline: [colors.card, colors.statusDanger],
  }[kind];
  return (
    <TouchableOpacity
      style={[
        styles.button,
        { backgroundColor: look[0] },
        (kind === "outline" || kind === "dangerOutline") && {
          borderWidth: 1,
          borderColor: colors.border,
        },
        disabled && !busy && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy }}
    >
      {busy ? (
        <ActivityIndicator color={look[1]} />
      ) : (
        <Text style={[styles.buttonText, { color: look[1] }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

/** A choice out of a few: filter, day, kind. The chosen one is black or white. */
export function Chip({
  label,
  active,
  onPress,
  style,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.buttonBackground : colors.card,
          borderColor: active ? colors.buttonBackground : colors.border,
        },
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text
        style={[
          styles.chipText,
          { color: active ? colors.buttonText : colors.text },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/** Chips in one line that scrolls sideways when it does not fit. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipScroll}
      contentContainerStyle={styles.chipRow}
    >
      {children}
    </ScrollView>
  );
}

type FieldProps = TextInputProps & {
  label?: string;
  hint?: string;
  error?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Text input with its label. The border darkens while typing. */
export function Field({
  label,
  hint,
  error,
  left,
  right,
  containerStyle,
  style,
  onFocus,
  onBlur,
  editable = true,
  multiline,
  ...input
}: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? colors.statusDanger
    : focused
      ? colors.text
      : colors.border;
  return (
    <View style={containerStyle}>
      {label ? (
        <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.field,
          multiline && styles.fieldTall,
          { backgroundColor: colors.card, borderColor },
          !editable && { backgroundColor: colors.surfaceSoft },
        ]}
      >
        {left}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          {...input}
          multiline={multiline}
          editable={editable}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.fieldInput,
            multiline && styles.fieldInputTall,
            webNoOutline,
            { color: editable ? colors.text : colors.textMuted },
            style,
          ]}
        />
        {right}
      </View>
      {error || hint ? (
        <Text
          style={[
            styles.fieldHint,
            { color: error ? colors.statusDanger : colors.textMuted },
          ]}
        >
          {error || hint}
        </Text>
      ) : null}
    </View>
  );
}

/** The one switch of the app: green when on, white knob. */
export function AppSwitch({
  value,
  onChange,
  label,
  disabled,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      trackColor={{ false: colors.borderSoft, true: colors.statusSuccess }}
      ios_backgroundColor={colors.borderSoft}
      thumbColor="#ffffff"
      // The browser has its own name for the colour when it is on.
      {...{ activeThumbColor: "#ffffff" }}
      accessibilityLabel={label}
    />
  );
}

export function CallButton({ phone, name }: { phone?: string; name?: string }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  if (!phone) return null;
  return (
    <TouchableOpacity
      style={[styles.call, { backgroundColor: colors.surfaceSoft }]}
      onPress={() =>
        Linking.openURL(`tel:${phone}`).catch(() =>
          showToast("Could not start the call", "error"),
        )
      }
      accessibilityRole="button"
      accessibilityLabel={`Call ${name || phone}`}
    >
      <Phone size={18} color={colors.text} />
    </TouchableOpacity>
  );
}

export function Empty({
  title,
  text,
  icon: Icon,
  action,
  onAction,
}: {
  title: string;
  text?: string;
  icon?: KitIcon;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.state}>
      {Icon ? (
        <View
          style={[
            styles.stateIcon,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Icon size={24} color={colors.textMuted} />
        </View>
      ) : null}
      <Text style={[styles.stateTitle, { color: colors.text }]}>{title}</Text>
      {text ? (
        <Text style={[styles.stateText, { color: colors.textMuted }]}>
          {text}
        </Text>
      ) : null}
      {action && onAction ? (
        <Button label={action} onPress={onAction} style={styles.retry} />
      ) : null}
    </View>
  );
}

export function Failed({
  onRetry,
  title = "This did not load",
}: {
  onRetry: () => void;
  title?: string;
}) {
  return (
    <View style={styles.state}>
      <Empty title={title} text="Check your connection and try again." />
      <Button
        label="Try again"
        kind="primary"
        onPress={onRetry}
        style={styles.retry}
      />
    </View>
  );
}

function Pulse({ style }: { style: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[{ backgroundColor: colors.surfaceStrong, opacity }, style]}
    />
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading">
      <Group>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={styles.skeletonRow}>
            <Pulse style={styles.skeletonTitle} />
            <Pulse style={styles.skeletonSub} />
          </View>
        ))}
      </Group>
    </View>
  );
}

type ListLike = {
  loading: boolean;
  failed: boolean;
  stale: boolean;
  load: () => Promise<void>;
};

/** Loading, failed and out-of-date states around a list. */
export function ListStates({
  list,
  children,
}: {
  list: ListLike;
  children: React.ReactNode;
}) {
  if (list.loading) return <ListSkeleton />;
  if (list.failed) return <Failed onRetry={list.load} />;
  return (
    <>
      {list.stale ? <Stale onRetry={list.load} /> : null}
      {children}
    </>
  );
}

export function Stale({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={styles.stale}
      onPress={onRetry}
      accessibilityRole="button"
    >
      <Text style={[styles.staleText, { color: colors.statusWarning }]}>
        Could not refresh. Tap to try again.
      </Text>
    </TouchableOpacity>
  );
}

/** Gives long virtualised lists the same look as Group. */
export function ListItem({
  index,
  count,
  children,
}: {
  index: number;
  count: number;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const first = index === 0;
  const last = index === count - 1;
  return (
    <View
      style={[
        styles.listItem,
        { backgroundColor: colors.card, borderColor: colors.border },
        first && styles.listFirst,
        last && styles.listLast,
      ]}
    >
      {!first ? (
        <View
          style={{
            height: StyleSheet.hairlineWidth,
            backgroundColor: colors.borderSoft,
          }}
        />
      ) : null}
      {children}
    </View>
  );
}

export const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  headerCompact: { minHeight: 56, paddingLeft: 8, gap: 0 },
  title: { flex: 1, fontSize: 28, fontWeight: "bold", letterSpacing: -0.4 },
  titleCompact: { flex: 1, fontSize: 18, fontWeight: "700" },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  segments: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
    padding: 3,
  },
  segment: {
    // Longer labels get more room, so none are cut off on small phones.
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minHeight: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  segmentText: { fontSize: 14, fontWeight: "600" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    marginHorizontal: 20,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 10 },
  section: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700" },
  sectionRight: { fontSize: 14 },
  group: {
    marginHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  rowValue: { alignItems: "flex-end" },
  rowAmount: {
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  info: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  infoLabel: { flexShrink: 1, fontSize: 15 },
  infoValue: {
    flexShrink: 1,
    fontSize: 15,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  strong: { fontWeight: "700" },
  button: {
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.4 },
  chip: {
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 14, fontWeight: "600" },
  chipScroll: { flexGrow: 0 },
  chipRow: { gap: 8, paddingHorizontal: 20 },
  fieldLabel: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  fieldTall: { alignItems: "flex-start" },
  fieldInput: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 12 },
  fieldInputTall: { minHeight: 96, textAlignVertical: "top" },
  fieldHint: { fontSize: 13, lineHeight: 18, marginTop: 6 },
  call: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  state: { alignItems: "center", paddingHorizontal: 32, paddingTop: 40 },
  stateIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  stateTitle: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  stateText: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 6,
  },
  retry: { marginTop: 18, minWidth: 140 },
  stale: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  staleText: { fontSize: 14, fontWeight: "600" },
  listItem: {
    marginHorizontal: 20,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: "hidden",
  },
  listFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  listLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  skeletonRow: { paddingHorizontal: 16, paddingVertical: 16, gap: 10 },
  skeletonTitle: { width: "52%", height: 14, borderRadius: 7 },
  skeletonSub: { width: "74%", height: 11, borderRadius: 6 },
});
