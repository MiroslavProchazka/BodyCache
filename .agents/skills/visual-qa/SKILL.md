---
name: visual-qa
description: Verify rendered frontend changes and visual regressions with screenshots, layout measurements, accessibility and interaction checks before delivery. Use for UI reviews too.
---

Read DESIGN.md for project commands and thresholds. Run a trusted local build with synthetic fixtures, no real accounts or remote writes. Compare the same route, state, fonts, dimensions and theme before and after. Keep evidence outside tracked source. If no baseline exists, label the first capture as a baseline.

1. Render every changed state. Start with a narrow phone, tablet and desktop. Probe both sides of changed breakpoints, short height, and cover to open to cover without reload for foldables. Wait for content and fonts, disable animation for captures. Check the actual motion separately if affected.
2. Measure document and shell overflow, clipped labels, shared edges, target size, collisions, focus visibility and clickability. Exclude intentional internal scrollers. Check text contrast on the rendered background against [WCAG AA](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) (4.5:1 normal, 3:1 large). Inspect keyboard order and zoom. Never infer contrast from a screenshot alone.
3. Open screenshots. Check the first action is obvious, grouping survives wrapping, touch controls remain reachable, and sticky elements leave the final item visible. Check long text and populated states where relevant. Exercise the interaction, including return or cancellation.
4. For authorized edits, fix the root cause and repeat the failing checks plus adjacent widths. Stop after three repair rounds or once passing. For review-only requests report defects without edits. Never refresh a baseline to silence a failure.
5. Report routes, sizes, evidence, remaining defects and untested states. Distinguish simulated sizes from physical device checks. Attach before and after images for UI changes, and a short interaction sample for behavioral changes.
