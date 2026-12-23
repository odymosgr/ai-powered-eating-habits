import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { commentStyles } from "@/components/ui/comment-styles";
import { Dialog, type DialogContent } from "@/components/ui/dialog";
import { MealCard } from "@/components/ui/meal-card";

import { useMeal, useRemoveMeal } from "./api";
import { MealActions } from "./components/meal-actions";
import { styles } from "./styles";

// One meal as its log thread ended on, without the animation.
export function MealDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meal, isError } = useMeal(id);
  const removal = useRemoveMeal();
  const [dialog, setDialog] = useState<DialogContent | null>(null);
  const insets = useSafeAreaInsets();

  function closeDialog() {
    setDialog(null);
    // The one dialog after a removal is its notice. It shows here, not on the
    // screen below: that can be Weekly Meals, whose landscape has no dialogs.
    if (removal.isSuccess) router.back();
  }

  return (
    <View style={styles.screen}>
      {!meal ? (
        isError ? (
          <Text style={styles.error}>Couldn&apos;t load this meal.</Text>
        ) : (
          <Text style={styles.empty}>Loading…</Text>
        )
      ) : meal.isRemoved ? (
        <Text style={styles.empty}>This meal was removed.</Text>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.details,
            { paddingBottom: 24 + insets.bottom },
          ]}
        >
          <MealCard meal={meal} />
          <View style={commentStyles.comment}>
            <Text style={styles.commentText}>{meal.comment}</Text>
          </View>
          <MealActions meal={meal} removal={removal} showDialog={setDialog} />
        </ScrollView>
      )}
      <Dialog content={dialog} onClose={closeDialog} />
    </View>
  );
}
