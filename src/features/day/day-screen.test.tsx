import { render, screen } from "@testing-library/react-native";

import { DayScreen } from "./day-screen";

test("shows the 'Today is:' label", async () => {
  await render(<DayScreen />);

  expect(screen.getByText("Today is:")).toBeOnTheScreen();
});

test("links to the Meal Logger, the Meal Room and the Weight Room", async () => {
  await render(<DayScreen />);

  const [first, second, third] = screen.getAllByRole("link");
  expect(first).toHaveTextContent("Meal Logger");
  expect(second).toHaveTextContent("Meal Room");
  expect(third).toHaveTextContent("Weight Room");
});
