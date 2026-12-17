import { Pressable, Text } from "react-native";

import { colors } from "@/components/ui/theme";

import { styles } from "../styles";
import { WaveDots } from "./wave-dots";

export function DoneButton({
  isFinishing,
  onPress,
}: {
  isFinishing: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Done"
      accessibilityState={{ busy: isFinishing, disabled: isFinishing }}
      disabled={isFinishing}
      onPress={onPress}
      style={[styles.primaryButton, isFinishing && styles.primaryButtonBusy]}
    >
      {isFinishing ? (
        <WaveDots color={colors.primary} />
      ) : (
        <Text style={styles.primaryButtonText}>Done ✓</Text>
      )}
    </Pressable>
  );
}
