import { type ComponentRef, type RefObject, useEffect, useState } from "react";
import { Keyboard, Platform, type View } from "react-native";

// How far the keyboard reaches into the view, measured rather than taken from
// the keyboard's height, since an edge-to-edge screen runs under the
// navigation bar.
export function useKeyboardOverlap(
  view: RefObject<ComponentRef<typeof View> | null>,
): number {
  const [overlap, setOverlap] = useState(0);

  useEffect(() => {
    const [show, hide] =
      Platform.OS === "ios"
        ? (["keyboardWillShow", "keyboardWillHide"] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subscriptions = [
      Keyboard.addListener(show, (event) => {
        view.current?.measureInWindow((_x, y, _width, height) =>
          setOverlap(Math.max(0, y + height - event.endCoordinates.screenY)),
        );
      }),
      Keyboard.addListener(hide, () => setOverlap(0)),
    ];
    return () => subscriptions.forEach((s) => s.remove());
  }, [view]);

  return overlap;
}
