# Agent log

# Agent log

Agent: Claude Code on the web (claude.ai), model Claude Sonnet 5.5.

## 2026-12-12: Plan and first working version

- **Asked:** "Build a public website that analyzes the college-town home sales dataset, working with a coding agent. This is Part 2 of the Website Project." I pasted the full Part 2 requirements and the data description sheet.
- **Agent produced:** `js/calc.js` (the rules and the answers to Q1 to Q10), `js/app.js` (filters, map, comparison, sortable table, URL state, theme toggle), `js/charts.js` and `index.html` with plain styling.
- **Checked or changed:** The agent compared its Q1 to Q10 results with a separate pandas calculation on a made-up dataset with the known data problems. The first comparison showed a mismatch for Davis, CA. The cause was in the test, not the site: "University of California, Davis" contains a comma and the test's CSV reader split it wrongly. After fixing the test, all ten answers matched, including prices of exactly $10,000 and $5,000,000 and a tax of exactly 10% of the price (excluded). The agent could not load the real CSV or the real chart and map libraries in its own environment, so I published the page and checked it on the live site.

## 2026-12-12: Bug fix, map tiles

- **Asked:** I sent a screenshot of the live site and asked why the map showed a repeated "API KEY REQUIRED" watermark.
- **Agent produced:** A change to `js/app.js` that uses OpenStreetMap tiles instead of CARTO tiles, and a CSS filter in `css/base.css` that darkens the tiles in dark mode.
- **Checked or changed:** The agent had not seen this problem because it could not load map tiles. On the live site the watermark was gone after the fix and I checked the map in light and dark mode.

## 2026-12-12: Bug fix, map over the sticky header

- **Asked:** I sent a screenshot where the map was drawn on top of the sticky header while scrolling.
- **Agent produced:** A change to `css/base.css` that gives the map its own stacking context.
- **Checked or changed:** After clearing the browser cache, the map scrolls under the header.

## 2026-12-12: Design round 1 (typography, palette, layout)

- **Asked:** Make the site look finished: a free font, a small color palette used everywhere, consistent spacing.
- **Agent produced:** `css/theme.css` with Inter for text, Fraunces for headings, light and dark palettes, cards and spacing.
- **Checked or changed:** I opened the live site and checked that the fonts and colors changed in both light and dark mode.

## 2026-12-12: Design round 2 (controls and interaction)

- **Asked:** Style the controls and add sort icons and focus states.
- **Agent produced:** `css/controls.css`: styled selects, inputs and buttons, the two-handle sliders, sort icons that show the sorted column and direction, hover and keyboard focus.
- **Checked or changed:** I tabbed through the filters with the keyboard and clicked the table headers to check the sort arrows.
## 2026-12-12: Design round 3 (chart finish and polish)

- **Asked:** Finish the charts and add the loading, empty and error states.
- **Agent produced:** a new `js/charts.js` (titles, axis labels, number formats, value labels, themed tooltips, highlighted answer bars) and `css/polish.css`.
- **Checked or changed:** I checked the charts in light and dark mode for titles, axis labels and formatted numbers.
