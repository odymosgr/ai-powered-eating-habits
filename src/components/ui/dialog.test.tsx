import { render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Dialog, type DialogContent } from "./dialog";

const phone = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const onRemove = jest.fn();
const onCancel = jest.fn();
const removeLunch: DialogContent = {
  icon: "calendar",
  title: "Remove Lunch?",
  message: "Thursday\nDecember 17",
  actions: [
    { label: "Remove", kind: "danger", onPress: onRemove },
    { label: "Cancel", kind: "cancel", onPress: onCancel },
  ],
};

afterEach(() => jest.clearAllMocks());

// Holds the open dialog, as a screen does.
function Host({
  content,
  metrics = phone,
}: {
  content: DialogContent;
  metrics?: typeof phone;
}) {
  const [dialog, setDialog] = useState<DialogContent | null>(content);
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <Dialog content={dialog} onClose={() => setDialog(null)} />
    </SafeAreaProvider>
  );
}

test("shows its title, message and buttons", async () => {
  await render(<Host content={removeLunch} />);

  expect(screen.getByRole("header", { name: "Remove Lunch?" })).toBeVisible();
  expect(screen.getByText("Thursday\nDecember 17")).toBeVisible();
  expect(screen.getByRole("button", { name: "Remove" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();
});

test.each([
  { label: "Remove", pressed: onRemove, other: onCancel },
  { label: "Cancel", pressed: onCancel, other: onRemove },
])("$label runs its own callback and closes", async (button) => {
  await render(<Host content={removeLunch} />);

  await userEvent.press(screen.getByRole("button", { name: button.label }));

  expect(button.pressed).toHaveBeenCalledTimes(1);
  expect(button.other).not.toHaveBeenCalled();
  expect(screen.queryByText("Remove Lunch?")).toBeNull();
});

test("a button can open the next dialog", async () => {
  function AskThenTell() {
    const [dialog, setDialog] = useState<DialogContent | null>({
      icon: "calendar",
      title: "Mark Saturday completed?",
      actions: [
        {
          label: "Mark completed",
          kind: "confirm",
          onPress: () =>
            setDialog({
              icon: "check",
              title: "Saturday is completed",
              actions: [{ label: "OK", kind: "confirm" }],
            }),
        },
      ],
    });
    return (
      <SafeAreaProvider initialMetrics={phone}>
        <Dialog content={dialog} onClose={() => setDialog(null)} />
      </SafeAreaProvider>
    );
  }
  await render(<AskThenTell />);

  await userEvent.press(screen.getByRole("button", { name: "Mark completed" }));

  expect(screen.queryByText("Mark Saturday completed?")).toBeNull();
  expect(screen.getByText("Saturday is completed")).toBeVisible();

  await userEvent.press(screen.getByRole("button", { name: "OK" }));

  expect(screen.queryByText("Saturday is completed")).toBeNull();
});

test("stays closed on an iPhone in landscape", async () => {
  const sideways = {
    ...phone,
    frame: { x: 0, y: 0, width: 844, height: 390 },
  };
  await render(<Host content={removeLunch} metrics={sideways} />);

  expect(screen.queryByText("Remove Lunch?")).toBeNull();
});
