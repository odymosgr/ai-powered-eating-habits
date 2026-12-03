---
name: data-map
description: Draw a data map page, the database tables behind one part of the app wired to the screens they feed, walked through its user journeys. Use when the user wants to see how a feature's data connects to its UI, for an existing feature or one being designed.
---

# Data map

A **data map** is one published page about one part of the app: an ER diagram of its tables, then those tables wired to the screens, one numbered wire per column a screen reads or a user action writes, grouped into user journeys. [template.html](template.html) is the finished page for the Meal Logger: copy it and change only what the steps below name.

## 1. Scope

Name the part of the app and list every table it reads or writes.

- Existing part: read its schema (`supabase/migrations/`, or the project's equivalent) and the screen code that queries it.
- New part: read its spec issue and prototype.

Done when every table the screens touch is listed, each with who writes it.

## 2. Journeys

List the user journeys through the part. The first is the fullest happy path; then one per alternative path that touches different data (a failure, a cancel, a resume). Break each into steps a user would name, and give each step its wires: `table.column`, the screen part, read or write, and one line on what it means.

Done when every column a screen reads or writes sits on at least one wire.

## 3. Fill the template

Copy [template.html](template.html) to `<scratchpad>/data-map-<part>/index.html`. Then change these places:

- **Hero:** `<title>`, `h1` (the part's name) and the lede (what the tables do and which screens they feed).
- **Data block:** the script section between `DATA` and `end of data`: `WRITERS`, `COMMON`, `T` (tables), `RELS` (relationships), `J` (journeys), `ERD_TYPES`. Its comments give each shape.
- **Screens:** the `.phones` markup. Draw each screen of the part from its real code or prototype, with the real copy. Put `data-u="<name>"` on every part a wire ends at. Give a part seen in only some journeys `data-only="<journey id> …"`. For a web screen, swap the phone frame for a browser frame.

Content rules:

- Each table and each column gets a one-sentence description of what it is for; that is what a tap on it shows. Same-named columns share one entry in `COMMON`.
- A column's comment (the last ER column) is short: allowed values, or a hint like "for the sweeper".
- A `RELS` sentence reads as plain English with its cardinality: "One thread holds one or more messages".
- A big table keeps its PKs, its FKs and the columns the wires use. Drop the rest.
- For a database that isn't relational, keep the cards and the wiring, and swap the ER section for the diagram that fits its model. A document store becomes a Mermaid `classDiagram`, with embedded documents as composition and references as association.

## 4. Check

Screenshot each journey with headless Chrome, then read the images:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --window-size=1300,4600 --virtual-time-budget=8000 --screenshot=<scratchpad>/<journey>.png "file://<page>?j=<journey id>"
```

Done when each screenshot shows:

- the ER diagram drawn, with black text
- no red "Wires with no target" line
- no column name broken mid-word
- no two badges overlapping

## 5. Publish

Publish the page as an artifact (`publish_files`, icon `diagram`). If one already exists for this part, republish it instead (`list_artifacts` with its title). Give the user the link.
