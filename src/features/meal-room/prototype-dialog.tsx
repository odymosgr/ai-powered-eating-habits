// PROTOTYPE, throwaway: the app's own confirmation and notice card, in place
// of the system Alert. One dialog at a time; each prototype screen mounts a host.
import { useSyncExternalStore } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

import { Icon, type IconName } from "./prototype-icons";

type Action = {
  label: string;
  kind?: "primary" | "danger" | "cancel";
  onPress?: () => void;
};
type Dialog = {
  icon?: IconName;
  title: string;
  message?: string;
  actions: Action[];
};

let dialog: Dialog | null = null;
const listeners = new Set<() => void>();
function set(next: Dialog | null) {
  dialog = next;
  listeners.forEach((l) => l());
}

export function ask(next: Dialog) {
  set(next);
}

// A notice: one OK button.
export function tell(
  title: string,
  message?: string,
  icon: IconName = "check",
) {
  set({ icon, title, message, actions: [{ label: "OK", kind: "primary" }] });
}

export function DialogHost() {
  const current = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => dialog,
  );
  if (!current) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={() => set(null)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {current.icon ? (
            <View style={styles.badge}>
              <Icon name={current.icon} color={colors.primary} size={26} />
            </View>
          ) : null}
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? (
            <Text style={styles.message}>{current.message}</Text>
          ) : null}
          <View style={styles.actions}>
            {current.actions.map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={() => {
                  set(null);
                  a.onPress?.();
                }}
                style={[
                  styles.button,
                  a.kind === "primary" && styles.primary,
                  a.kind === "danger" && styles.danger,
                  a.kind === "cancel" && styles.cancel,
                ]}
              >
                <Text
                  style={[
                    styles.buttonText,
                    a.kind === "primary" && { color: colors.onPrimary },
                    a.kind === "danger" && { color: colors.onPrimary },
                    a.kind === "cancel" && { color: colors.muted },
                  ]}
                >
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.background,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: "center",
    gap: 8,
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.fill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  message: {
    fontSize: fontSizes.body,
    color: colors.text,
    textAlign: "center",
    lineHeight: 21,
  },
  actions: { alignSelf: "stretch", gap: 8, marginTop: 12 },
  button: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  primary: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.error },
  cancel: { borderWidth: 1, borderColor: colors.muted },
  buttonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
});
