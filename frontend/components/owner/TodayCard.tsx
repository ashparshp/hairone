import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { plural } from "../../utils/adminDisplay";
import { byStartTime, getBarberName } from "../../utils/bookingDisplay";
import { getIndiaDay } from "../../utils/date";
import { Button, Group, Row, Section } from "../ui/Kit";
import {
  formatVisitDay,
  getVisitMoney,
  getVisitName,
  getVisitServices,
  isBlock,
  type Visit,
} from "./visits";

type TodayCardProps = {
  /** Visits from today on. null when they could not be loaded. */
  visits: Visit[] | null;
  onRetry: () => void;
  onOpenToday: () => void;
  onOpenUpcoming: () => void;
  onAddWalkIn: () => void;
};

const NEXT_ROWS = 2;

/** What the salon has to do now: answer, finish, and the next customer. */
export function TodayCard({
  visits,
  onRetry,
  onOpenToday,
  onOpenUpcoming,
  onAddWalkIn,
}: TodayCardProps) {
  const today = getIndiaDay();
  const all = (visits || [])
    .filter((visit) => !isBlock(visit))
    .sort(byStartTime);
  const requests = all.filter((visit) => visit.status === "pending");
  const here = all.filter((visit) => visit.status === "checked-in");
  const [next, ...later] = all.filter((visit) => visit.status === "upcoming");
  const laterToday = later.filter((visit) => visit.date === today);
  const count = all.filter(
    (visit) => visit.date === today && visit.status !== "cancelled",
  ).length;

  return (
    <>
      <Section title="Today" right={count ? plural(count, "visit") : undefined} />
      <Group>
        {requests.length ? (
          <Row
            title={plural(requests.length, "new request")}
            subtitle="Waiting for your answer"
            onPress={
              requests.every((visit) => visit.date === today)
                ? onOpenToday
                : onOpenUpcoming
            }
          />
        ) : null}
        {here.length ? (
          <Row
            title={
              here.length === 1
                ? `${getVisitName(here[0])} is here`
                : `${here.length} customers are here`
            }
            subtitle="Complete the visit when it is done"
            onPress={onOpenToday}
          />
        ) : null}
        <View style={styles.main}>
          {!visits ? (
            <Words
              title="Your visits did not load"
              text="Check your connection and try again."
            />
          ) : next ? (
            <NextVisit visit={next} />
          ) : (
            <Words
              title={count ? "Nobody else is booked" : "No visits yet"}
              text="New bookings show here."
            />
          )}
          <View style={styles.buttons}>
            {visits ? (
              <Button
                label="Open schedule"
                onPress={next && next.date !== today ? onOpenUpcoming : onOpenToday}
                style={styles.button}
              />
            ) : (
              <Button label="Try again" onPress={onRetry} style={styles.button} />
            )}
            <Button
              label="Add walk-in"
              kind="plain"
              onPress={onAddWalkIn}
              style={styles.button}
            />
          </View>
        </View>
        {laterToday.slice(0, NEXT_ROWS).map((visit) => (
          <Row
            key={visit._id}
            left={<Time visit={visit} />}
            title={getVisitName(visit)}
            titleLines={1}
            subtitle={describe(visit)}
            onPress={onOpenToday}
          />
        ))}
        {laterToday.length > NEXT_ROWS ? (
          <Row
            title={`${laterToday.length - NEXT_ROWS} more today`}
            onPress={onOpenToday}
          />
        ) : null}
      </Group>
    </>
  );
}

function Time({ visit }: { visit: Visit }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.time, { color: colors.text }]}>{visit.startTime}</Text>
  );
}

/** "Hair Color with Vikas" */
const describe = (visit: Visit) => {
  const barber = getBarberName(visit);
  const what = getVisitServices(visit) || "Walk-in";
  return barber ? `${what} with ${barber}` : what;
};

function NextVisit({ visit }: { visit: Visit }) {
  const { colors } = useTheme();
  const money = getVisitMoney(visit);
  const day = formatVisitDay(visit.date);
  return (
    <>
      <Text style={[styles.line, { color: colors.textMuted }]}>Next visit</Text>
      <Text style={[styles.when, { color: colors.text }]}>
        {day === "Today" ? visit.startTime : `${day}, ${visit.startTime}`}
      </Text>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
        {getVisitName(visit)}
      </Text>
      <Text
        style={[styles.line, { color: colors.textMuted }]}
        numberOfLines={2}
      >
        {describe(visit)}
      </Text>
      {money ? (
        <Text
          style={[
            styles.line,
            { color: money.paid ? colors.statusSuccess : colors.text },
          ]}
        >
          {money.text}
        </Text>
      ) : null}
    </>
  );
}

function Words({ title, text }: { title: string; text: string }) {
  const { colors } = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.line, { color: colors.textMuted }]}>{text}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  main: { padding: 16 },
  when: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginTop: 2,
    marginBottom: 6,
  },
  time: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  name: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  title: { fontSize: 18, lineHeight: 24, fontWeight: "700", marginBottom: 2 },
  line: { fontSize: 14, lineHeight: 20 },
  // Below each other when a small phone has no room for both labels.
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 },
  button: { flexGrow: 1, flexBasis: "40%", minWidth: 135, paddingHorizontal: 8 },
});
