import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Star } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { TextButton } from "../ui/Kit";
import { UserAvatar } from "../UserAvatar";

type ReviewRowProps = {
  review: {
    rating: number;
    comment?: string;
    createdAt: string;
    userId?: { name?: string; avatar?: string } | null;
  };
  /** "Report" for customers, "Remove" for the admin. */
  action?: { label: string; onPress: () => void };
};

/** "26 Dec", with the year once it is not this one. */
const formatReviewDate = (createdAt: string) => {
  const date = new Date(createdAt);
  if (isNaN(date.getTime())) return "";
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  const year = date.getFullYear();
  const day = `${date.getDate()} ${month}`;
  return year === new Date().getFullYear() ? day : `${day} ${year}`;
};

export function ReviewRow({ review, action }: ReviewRowProps) {
  const { colors } = useTheme();
  const name = review.userId?.name || "Customer";
  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <UserAvatar uri={review.userId?.avatar} name={name} size={36} />
        <View style={styles.who}>
          <Text
            style={[styles.name, { color: colors.text }]}
            numberOfLines={1}
          >
            {name}
          </Text>
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={`${review.rating} of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const color =
                star <= review.rating ? colors.ratingStar : colors.borderSoft;
              return <Star key={star} size={13} color={color} fill={color} />;
            })}
          </View>
        </View>
        <Text style={[styles.date, { color: colors.textMuted }]}>
          {formatReviewDate(review.createdAt)}
        </Text>
      </View>
      {review.comment ? (
        <Text style={[styles.comment, { color: colors.text }]}>
          {review.comment}
        </Text>
      ) : null}
      {action ? (
        <TextButton
          label={action.label}
          tone="muted"
          onPress={action.onPress}
          accessibilityLabel={`${action.label} the review by ${name}`}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 14 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  who: { flex: 1, gap: 3 },
  name: { fontSize: 15, fontWeight: "600" },
  stars: { flexDirection: "row", gap: 2 },
  date: { fontSize: 13, alignSelf: "flex-start" },
  action: { alignSelf: "flex-start", marginTop: 4, marginBottom: -10 },
  comment: { fontSize: 15, lineHeight: 21, marginTop: 10 },
});
