import { useSyncExternalStore } from "react";

// Weekly Meals' Timegrid switch: off at start, kept until the app restarts.
let isOn = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toggle() {
  isOn = !isOn;
  listeners.forEach((listener) => listener());
}

export function useTimegrid() {
  return { isOn: useSyncExternalStore(subscribe, () => isOn), toggle };
}
