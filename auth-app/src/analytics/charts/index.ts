/**
 * The Analytics section's shared chart parts (docs/plans/analytics-section.md, 17.2). Plain HTML, CSS and inline SVG
 * from the console's tokens; no chart library. Every part takes its data and a one-sentence label for a screen reader,
 * draws its four states inside a `Block`, and has a text form through `TableView`.
 *
 *   HBars        bars on one start line, each ending in its number          (AnalyticsCharts.tsx)
 *   Columns      one series over time, with a part, the period before, "so far"
 *   ColumnRows   small multiples of Columns on one time axis
 *   BulletRow    a bar, a tick for before, the value in text
 *   Meter        hired of target: segments up to 8, then a bar, "3 of 5"
 *   SplitBar     one whole in parts, thin, the counts written beside it
 *   HeatGrid     weekday by hour, three named steps of one hue, the best slot in a sentence
 *   StepLine     a short funnel of bars, each step's rate in words
 *   MilestoneLine dots on a line at their day
 *   Figures      the figure row, unboxed; a figure may open its records
 *   Sentences    plain sentences, each ending in a small button
 *   Takeaway     the one line above a chart that says what it shows
 *   RecordList   whole-row buttons, paged, "View all"
 *   Tip          the one tooltip layer: value first, on hover and on focus
 */
import "./charts.css";

export { HBars, type HBar } from "../../AnalyticsCharts";
export { Columns, ColumnRows, axisTicks, lastPartial, type Col, type ColumnRow, type Hue } from "./Columns";
export { BulletRow, Meter, SplitBar, type Bullet, type SplitPart } from "./Bars";
export { HeatGrid, heatStep, heatTakeaway, HEAT_STEPS, HEAT_WORDS, type HeatCell } from "./HeatGrid";
export { StepLine, MilestoneLine, type Step, type Milestone } from "./Lines";
export { Figures, Sentences, Takeaway, type Figure, type Sentence } from "./Text";
export { RecordList, type RecordListProps } from "./RecordList";
export { Tip, tipOf } from "./Tip";
export { Block, TableView, useAfter, type BlockState, type Ghost } from "./Block";
