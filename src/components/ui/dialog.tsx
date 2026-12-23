import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  useSafeAreaFrame,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { Icon, type IconName } from "./icon";
import { colors, fontSizes } from "./theme";

export type DialogContent = {
  icon: IconName;
  title: string;
  // One centred line per "\n".
  message?: string;
  // Top to bottom, each with its own label.
  actions: {
    label: string;
    kind: "confirm" | "danger" | "cancel";
    onPress?: () => void;
  }[];
};

const MARGIN = 28;
const BADGE = 52;

// The app's confirmations and notices, in place of the system's alerts (spec
// #38, UI). A screen keeps its open dialog in state, null for none, so it has
// one at a time. Every button closes it; the phone's back only closes it.
export function Dialog({
  content,
  onClose,
}: {
  content: DialogContent | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  // A Modal is portrait-only on iPhone unless given supportedOrientations, and
  // React Native warns it can crash over a landscape-only screen. So a dialog
  // stays closed there. iOS only: an Android split screen can be wide too.
  const isIosLandscape = Platform.OS === "ios" && frame.width > frame.height;
  if (!content || isIosLandscape) return null;

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: insets.top + MARGIN,
            paddingBottom: insets.bottom + MARGIN,
            paddingLeft: insets.left + MARGIN,
            paddingRight: insets.right + MARGIN,
          },
        ]}
      >
        {/* Scrolls only when large text outgrows the screen. */}
        <ScrollView
          alwaysBounceVertical={false}
          style={styles.card}
          contentContainerStyle={styles.cardContent}
        >
          <View style={styles.badge}>
            <Icon name={content.icon} color={colors.primary} size={26} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {content.title}
          </Text>
          {content.message ? (
            <Text style={styles.message}>{content.message}</Text>
          ) : null}
          <View style={styles.actions}>
            {content.actions.map(({ label, kind, onPress }) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  // Closes first, so the callback can open the next dialog.
                  onClose();
                  onPress?.();
                }}
                style={[styles.button, styles[kind]]}
              >
                <Text
                  style={[
                    styles.buttonText,
                    kind === "cancel" && styles.cancelText,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.backdrop,
  },
  // As tall as its content, up to the screen.
  card: {
    flexGrow: 0,
    width: "100%",
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: colors.background,
  },
  cardContent: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    marginBottom: 4,
    borderRadius: BADGE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
  title: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  message: {
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.text,
    textAlign: "center",
  },
  actions: { alignSelf: "stretch", gap: 8, marginTop: 12 },
  button: { paddingVertical: 13, borderRadius: 14, alignItems: "center" },
  confirm: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.error },
  cancel: { borderWidth: 1, borderColor: colors.muted },
  buttonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
    textAlign: "center",
  },
  cancelText: { color: colors.muted },
});
