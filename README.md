# College-Town Home Sales Explorer

**Live site: https://ayushdudi2004-prog.github.io/campustown-home-sales-part2/**

## What this site answers

A report and explorer for 35,442 home sales near 11 US university campuses (collected March 2026). It answers ten business questions, each with a written answer computed from the data and a chart:

- **Q1 to Q6 (full dataset):** which city has the highest median sale price; which city's mean price sits furthest above its median; how the price rule changes the ranking of cities by mean price; the 2024 to 2025 change in median price for each campus area; median days on market by campus area; and annual property tax as a percent of sale price by campus area.
- **Q7 to Q10 (visitor settings, recomputed live):** the lowest-priced city for a chosen number of bedrooms; the fastest-selling city in a chosen price range; sales per month for a chosen city and year; and the median distance to campus for a chosen campus area, budget and minimum number of bedrooms.

The page also has an **Explore** section with filters (campus area or city, year, bedrooms, price, distance to campus, year built, garage, basement, fireplace), a campus map that filters the page, a side-by-side comparison of two places, a sortable results table, light and dark modes, and shareable links (the filters are stored in the page address). Two short **Insights** sections cover a data-quality problem (impossible prices) and what it was like to build this with a coding agent.

## How it was built

I directed a coding agent (Claude, in a Claude Code session on claude.ai, model Claude Sonnet 5.5) to write the site. It is plain HTML, CSS and JavaScript with no build step, and it loads the CSV in the browser with PapaParse. Charts use Chart.js, the map uses Leaflet with CARTO map tiles, and the fonts (Inter and Fraunces) come from Google Fonts.

How the work was checked:

- All ten answers are computed in `js/calc.js`. The agent tested that file against a separate pandas calculation on a made-up dataset that contains the data's known problems (a $0 sale, a $81 million sale, a $1,000,000,000 tax bill, blank dates, prices of exactly $10,000 and $5,000,000).
- A headless browser test checked the filters, map selection, slider and number inputs, sorting, theme toggle, shareable links, the empty state and the phone layout.

The design was improved over several rounds, each its own commit: a first working version, then typography, palette and layout; controls and interaction details; and chart finish and polish. The commit history shows each round.

## Data notes

- **Price rule:** only sales from $10,000 to $5,000,000, inclusive, count as having a valid price. Q2 and Q3 use all rows on purpose, and Q9 counts every sale that has a sale date.
- **Days on market** is contract date minus list date, only for sales that have both dates (28,042 of 35,442). A blank date is never treated as zero.
- **Price per square foot** is only computed when living area is at least 300 sq ft.
- **Property tax (Q6)** uses sales with a valid price and a tax amount above $0 and below 10% of the sale price, which removes obvious errors such as a $1,000,000,000 tax bill.
- **Medians** are used instead of means, except where a question asks for the mean.
- **Missing values:** blank garage, basement and fireplace values are "Unknown", not "No".
- **No deduplication by address:** some addresses appear more than once (mostly condo units in State College), so every sale is kept and `listing_id` is the key.
- The `home_type` column is not used because the data description sheet says it is unreliable.

The full list of rules is also on the site, in the "Data and methods" section.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The page |
| `css/` | `base.css` (layout), `theme.css` (type, palette, spacing), `controls.css` (controls and interaction), `polish.css` (loading and empty states) |
| `js/calc.js` | Data rules and the answers to Q1 to Q10 |
| `js/charts.js` | Shared Chart.js styling and number formats |
| `js/app.js` | Filters, map, comparison, table and page wiring |
| `data/` | The dataset in five formats (unchanged) |
| `docs/data_description_sheet.md` | What every column means |
| `AGENT_LOG.md` | Log of the work done with the coding agent |

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.
