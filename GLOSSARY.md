# AI-Powered Eating Habits

The words we use for the app's domain: what users log and how the app reads it. Product detail lives in the [product plan](docs/product-plan.md).

## Time

**Day**:
A calendar day in the user's timezone, changing at midnight. Later, at a boundary set from the user's sleep ([plan §3.3](docs/product-plan.md#33-days)).

**Week**:
Monday to Sunday. It belongs to the month its Monday falls in.

## Bodyweight

**Bodyweight entry attempt**:
One save for a day: a weight, or none to clear the day, either confirmed or declined at a pop-up. Kept forever, never changed.
_Avoid_: Entry, measurement, log

**Bodyweight**:
A day's weight: the weight of its latest confirmed bodyweight entry attempt. A day whose latest confirmed attempt clears it has none.
_Avoid_: Weight (alone), BW

**Weight Room**:
The screen where users log their bodyweight and see it week by week.
_Avoid_: Weight Viewer

**Weekly trend**:
The change, in %, of a week's average bodyweight from the previous week's average. N/A when either week has fewer than 4 logged days.
_Avoid_: Trend (alone), week trend, weekly change

**Recent trend**:
The change, in %, of the average bodyweight of the last 3 days, ending today, from the 3 days before them. N/A when either group has fewer than 2 bodyweights.
_Avoid_: Trend (alone), current trend

## Meals

**Meal Logger**:
The screen where users log what they ate, one log thread at a time.
_Avoid_: Meal Log, meal log screen

**Meal Room**:
The screen where users see one day's meal events in time order.
_Avoid_: Day page, day view

**Meal details view**:
The read-only screen of one **meal event**, as its **log thread** ends on, where it can be removed or replaced.
_Avoid_: Meal view, meal card, meal screen

**Completed day**:
A **day** the user marked as fully logged, with no **meal event** logged, removed or replaced for it since.
_Avoid_: Complete day, marked day, closed day, locked day

**Weekly Meals**:
The screen that shows a week's meal events, one column per day.
_Avoid_: Meal calendar, meal week

**Log thread**:
One meal's conversation between the user and the app's AI, from the first words to Done.
_Avoid_: Chat, conversation

**Meal event**:
One eating occasion, made of one or more meal items.
_Avoid_: Meal entry

**Meal item**:
A part of a meal event worth logging on its own, such as a food or a caloric drink.
_Avoid_: Item (alone), food, ingredient
