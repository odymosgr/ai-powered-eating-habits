import { requireOptionalNativeModule } from "expo";

// Null in a dev build made before the module was added: importing the package
// there would crash the app, so the screen stays in portrait instead.
const ScreenOrientation = requireOptionalNativeModule("ExpoScreenOrientation")
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("expo-screen-orientation") as typeof import("expo-screen-orientation"))
  : null;

// Turns the screen to landscape, either way up. Returns the way back to
// app.json's portrait, so a focus effect can take it as it is. The lock wins
// over app.json on phones, but it's a request: Android 16 ignores it on large
// screens and iOS 27 may refuse it, so the screen must work in any shape.
// It has no effect while a navigator sets its own `orientation` option.
export function lockToLandscape(): () => void {
  lock("LANDSCAPE");
  return () => lock("PORTRAIT_UP");
}

function lock(orientation: "LANDSCAPE" | "PORTRAIT_UP") {
  ScreenOrientation?.lockAsync(
    ScreenOrientation.OrientationLock[orientation],
  ).catch(() => {
    // Refused: the screen still works in the shape it has.
  });
}
