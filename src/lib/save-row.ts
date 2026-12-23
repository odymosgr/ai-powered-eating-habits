export type SaveCallbacks = {
  onSuccess?: () => void;
  // `retry` saves the same row again, ID included, so a save that did land
  // isn't doubled.
  onError: (retry: () => void) => void;
};

// Saves a new row with a mutation's `mutate`.
export function saveRow<Row>(
  mutate: (
    row: Row,
    options: { onSuccess?: () => void; onError: () => void },
  ) => void,
  row: Row,
  callbacks: SaveCallbacks,
) {
  mutate(row, {
    onSuccess: callbacks.onSuccess,
    onError: () => callbacks.onError(() => saveRow(mutate, row, callbacks)),
  });
}
