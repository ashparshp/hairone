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
  type ViewProps,
  type ViewStyle,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Reanimated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  Search,
  X,
} from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { tick } from "../../utils/haptics";
import { EASE_OUT, Pop } from "../AnimatedViews";
import { Press } from "./Press";

export const TAB_BAR_SPACE = 116;
/** How far everything that is not a row fades while it is pressed. */
export const PRESSED = 0.7;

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
          onPress={once(onBack)}
          style={styles.back}
          activeOpacity={PRESSED}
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

const SLIDE = { duration: 200, easing: EASE_OUT };

export function Segments<K extends string>({
  items,
  value,
  onChange,
}: SegmentsProps<K>) {
  const { colors, theme } = useTheme();
  const places = useRef<Partial<Record<K, { x: number; width: number }>>>({});
  const [placed, setPlaced] = useState(false);
  const left = useSharedValue(0);
  const width = useSharedValue(0);

  useEffect(() => {
    const place = places.current[value];
    if (!place) return;
    left.value = withTiming(place.x, SLIDE);
    width.value = withTiming(place.width, SLIDE);
  }, [value, left, width]);

  const thumbStyle = useAnimatedStyle(() => ({
    width: width.value,
    transform: [{ translateX: left.value }],
  }));

  const track = theme === "dark" ? colors.card : colors.surfaceStrong;
  const thumb = theme === "dark" ? colors.surfaceStrong : colors.card;
  return (
    <View
      style={[styles.segments, { backgroundColor: track }]}
      accessibilityRole="tablist"
    >
      {placed ? (
        <Reanimated.View
          pointerEvents="none"
          style={[styles.thumb, { backgroundColor: thumb }, thumbStyle]}
        />
      ) : null}
      {items.map((item) => {
        const active = item.key === value;
        return (
          <TouchableOpacity
            key={item.key}
            style={[
              styles.segment,
              // Until its place is known, the colour does not have to move.
              active && !placed && { backgroundColor: thumb },
            ]}
            onLayout={(e) => {
              const place = e.nativeEvent.layout;
              places.current[item.key] = place;
              if (!active) return;
              left.value = place.x;
              width.value = place.width;
              setPlaced(true);
            }}
            onPress={() => {
              if (!active) tick();
              onChange(item.key);
            }}
            activeOpacity={PRESSED}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[
                styles.segmentText,
                { color: active ? colors.text : colors.statusInfo },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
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
        { backgroundColor: colors.card, borderColor: colors.borderSoft },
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

export function Section({
  title,
  right,
  action,
  actionLabel = action,
  onAction,
}: {
  title: string;
  right?: string;
  /** A short word such as "Change", to press. */
  action?: string;
  /** Says what it changes, for who cannot see the title next to it. */
  actionLabel?: string;
  onAction?: () => void;
}) {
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
      {action ? (
        <TouchableOpacity
          onPress={once(onAction)}
          hitSlop={14}
          activeOpacity={PRESSED}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={[styles.sectionAction, { color: colors.text }]}>
            {action}
          </Text>
        </TouchableOpacity>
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
        <View key={index}>
          {index > 0 ? (
            <View style={[styles.line, { backgroundColor: colors.border }]} />
          ) : null}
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

/** The icon at the start of a row, on a soft square of its own. */
export function IconTile({
  icon: Icon,
  color,
}: {
  icon: KitIcon;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surfaceSoft }]}>
      <Icon size={19} color={color ?? colors.text} />
    </View>
  );
}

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
      {Icon ? <IconTile icon={Icon} color={toneColor(titleTone)} /> : null}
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
      onPress={once(onPress)}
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

/**
 * The next step often has its button in the same place. Without this pause a
 * double tap on "Cancel visit" would also confirm it.
 */
const PAUSE = 500;
let lastPress = 0;
export const justPressed = () => Date.now() - lastPress < PAUSE;
export const once = (action?: () => void) => () => {
  if (justPressed()) return;
  lastPress = Date.now();
  action?.();
};

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** outline sits on the page or a sheet, plain on a card. */
  kind?: "primary" | "plain" | "outline";
  size?: "normal" | "small";
  icon?: KitIcon;
  busy?: boolean;
  disabled?: boolean;
  /** Only for the place in the layout, such as flex or margin. */
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  kind = "primary",
  size = "normal",
  icon: Icon,
  busy,
  disabled,
  style,
}: ButtonProps) {
  const { colors, theme } = useTheme();
  const small = size === "small";
  const off = Boolean(disabled && !busy);
  const look = {
    primary: [colors.buttonBackground, colors.buttonText],
    plain: [colors.surfaceSoft, colors.text],
    outline: [colors.card, colors.text],
  }[kind];
  // Its own quiet colours: a faded black button still looks ready to press.
  const offFill = theme === "dark" ? colors.surfaceSoft : colors.surfaceStrong;
  const fill = off ? offFill : look[0];
  const color = off ? colors.textMuted : look[1];
  const outlined = kind === "outline";
  return (
    <Press
      style={[
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: fill },
        outlined && {
          borderWidth: 1,
          borderColor: off ? fill : colors.border,
        },
        style,
      ]}
      onPress={once(onPress)}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy }}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {Icon ? <Icon size={small ? 16 : 18} color={color} /> : null}
          <Text
            style={[
              styles.buttonText,
              small && styles.buttonTextSmall,
              { color },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Press>
  );
}

/** A quiet action made of words, for the second or third thing to do. */
export function TextButton({
  label,
  onPress,
  tone = "default",
  icon: Icon,
  busy,
  disabled,
  accessibilityLabel = label,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: "default" | "muted";
  icon?: KitIcon;
  busy?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const color = disabled ? colors.textMuted : toneColor(tone);
  return (
    <TouchableOpacity
      style={[styles.textButton, style]}
      onPress={once(onPress)}
      disabled={disabled || busy}
      activeOpacity={PRESSED}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy }}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {Icon ? <Icon size={18} color={color} /> : null}
          <Text style={[styles.textButtonText, { color }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

/** A button that is only an icon. The label is read aloud. */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  look = "none",
  square,
  muted,
  fill,
  selected,
  disabled,
  style,
}: {
  icon: React.ComponentType<{ size?: number; color?: string; fill?: string }>;
  label: string;
  onPress: () => void;
  /** soft on a card, outline on the page, photo on a picture or on black. */
  look?: "none" | "soft" | "outline" | "photo";
  /** As high as a button or field it stands next to. */
  square?: boolean;
  muted?: boolean;
  /** Fills the shape of the icon, for example a saved heart. */
  fill?: string;
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const color =
    look === "photo"
      ? colors.white
      : muted || disabled
        ? colors.textMuted
        : colors.text;
  return (
    <Press
      scaleTo={0.92}
      style={[
        styles.iconButton,
        square && styles.iconSquare,
        look === "soft" && { backgroundColor: colors.surfaceSoft },
        look === "outline" && {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: square ? colors.borderSoft : colors.border,
        },
        look === "photo" && styles.iconPhoto,
        style,
      ]}
      onPress={once(onPress)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
    >
      <Pop on={Boolean(fill)}>
        <Icon size={square ? 20 : 22} color={color} fill={fill || "none"} />
      </Pop>
    </Press>
  );
}

/** The bar that keeps the main button of a page in view. */
export function BottomBar({
  children,
  onLayout,
}: {
  children: React.ReactNode;
  onLayout?: ViewProps["onLayout"];
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      onLayout={onLayout}
      style={[
        styles.bottomBar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 14),
        },
      ]}
    >
      {children}
    </View>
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
    <Press
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.buttonBackground : colors.card,
          borderColor: active ? colors.buttonBackground : colors.border,
        },
        style,
      ]}
      onPress={() => {
        if (!active) tick();
        onPress();
      }}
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
    </Press>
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
      : colors.borderSoft;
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

/** The whole row is the switch, so it is easy to hit. */
export function SwitchRow({
  title,
  text,
  icon: Icon,
  value,
  onChange,
  style,
}: {
  title: string;
  text?: string;
  icon?: KitIcon;
  value: boolean;
  onChange: (value: boolean) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[styles.row, style]}
      onPress={() => onChange(!value)}
      activeOpacity={0.6}
      accessibilityRole="switch"
      aria-checked={value}
      accessibilityLabel={title}
      accessibilityHint={text}
    >
      {Icon ? <IconTile icon={Icon} /> : null}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        {text ? (
          <Text style={[styles.rowSub, { color: colors.textMuted }]}>
            {text}
          </Text>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppSwitch label={title} value={value} onChange={onChange} />
      </View>
    </TouchableOpacity>
  );
}

export function CallButton({
  phone,
  name,
  look = "soft",
  square,
}: {
  phone?: string;
  name?: string;
  look?: "soft" | "outline";
  square?: boolean;
}) {
  const { showToast } = useToast();
  if (!phone) return null;
  return (
    <IconButton
      icon={Phone}
      label={`Call ${name || phone}`}
      look={look}
      square={square}
      onPress={() =>
        Linking.openURL(`tel:${phone}`).catch(() =>
          showToast("Could not start the call", "error"),
        )
      }
    />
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
    <Empty
      title={title}
      text="Check your connection and try again."
      action="Try again"
      onAction={onRetry}
    />
  );
}

export function Pulse({ style }: { style: StyleProp<ViewStyle> }) {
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
        <View style={[styles.line, { backgroundColor: colors.border }]} />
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
    borderRadius: 14,
    padding: 3,
  },
  segment: {
    // Longer labels get more room, so none are cut off on small phones.
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minHeight: 44,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  thumb: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: 11,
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
  sectionAction: { fontSize: 14, fontWeight: "600" },
  group: {
    marginHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  // Starts where the text of a row does, so the rows read as one surface.
  line: { height: 1, marginLeft: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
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
    flexDirection: "row",
    gap: 8,
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonSmall: { minHeight: 44, paddingHorizontal: 14 },
  buttonText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  buttonTextSmall: { fontSize: 14, fontWeight: "600" },
  textButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
  },
  textButtonText: { fontSize: 15, fontWeight: "600" },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  iconSquare: { width: 50, height: 50, borderRadius: 14 },
  iconPhoto: { backgroundColor: "rgba(0,0,0,0.45)" },
  bottomBar: {
    borderTopWidth: 1,
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  chip: {
    minHeight: 44,
    borderRadius: 22,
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
