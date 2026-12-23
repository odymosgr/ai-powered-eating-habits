import type { DialogContent } from "./dialog";
import type { IconName } from "./icon";

// Every failed save asks the same way. `retry` must save the same row again,
// ID included, so a save that did land isn't doubled.
export function saveFailedDialog(
  // The one of the dialog that started the save.
  icon: IconName,
  retry: () => void,
): DialogContent {
  return {
    icon,
    title: "Couldn't save",
    message: "Check your internet connection and try again.",
    actions: [
      { label: "Try again", kind: "confirm", onPress: retry },
      { label: "Cancel", kind: "cancel" },
    ],
  };
}
