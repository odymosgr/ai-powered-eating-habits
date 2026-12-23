import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { commentStyles } from "@/components/ui/comment-styles";
import { MealCard } from "@/components/ui/meal-card";

import { useMeal } from "./api";
import { styles } from "./styles";

// One meal as its log thread ended on, without the animation.
export function MealDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meal, isError } = useMeal(id);
  const insets = useSafeAreaInsets();

  if (!meal) {
    return (
      <View style={styles.screen}>
        {isError ? (
          <Text style={styles.error}>Couldn&apos;t load this meal.</Text>
        ) : (
          <Text style={styles.empty}>Loading…</Text>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.details,
        { paddingBottom: 24 + insets.bottom },
      ]}
    >
      <MealCard meal={meal} />
      <View style={commentStyles.comment}>
        <Text style={styles.commentText}>{meal.comment}</Text>
      </View>
    </ScrollView>
  );
}
