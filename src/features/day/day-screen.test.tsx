import { render, screen } from "@testing-library/react-native";

import { DayScreen } from "./day-screen";

test("shows the 'Today is:' label", async () => {
  await render(<DayScreen />);

  expect(screen.getByText("Today is:")).toBeOnTheScreen();
});

test("links to the Meal Logger above the Weight Room", async () => {
  await render(<DayScreen />);

  const [first, second] = screen.getAllByRole("link");
  expect(first).toHaveTextContent("Meal Logger");
  expect(second).toHaveTextContent("Weight Room");
});
