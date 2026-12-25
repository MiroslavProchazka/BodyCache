---
name: frontend-design
description: Use before creating or changing web screens, layout, responsive behavior or UI tokens. Skip backend-only changes. Follow the product’s own design language.
---

Read the root DESIGN.md and the theme, shell and closest existing screen first. Identify the main user task, input mode, information density and smallest useful window. Capture the current state before changing it. Keep product conventions ahead of external examples.

If no contract exists and design setup is in scope, write DESIGN.md with the canonical theme path, named type and color roles, spacing scale, radii, hit areas, column limits, content-driven breakpoints, state behavior and test commands. Record one worked screen and one exception. Avoid duplicating the theme in another stylesheet.

Pick one primary reference when local guidance is missing. Borrow individual principles as needed.

- [Apple layout](https://developer.apple.com/design/human-interface-guidelines/layout) for readable grouping, alignment and safe areas. Reserve space for persistent controls.
- [Google adaptive layouts](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes) for adapting to available dimensions. Preserve state on resize. Native dp and pt are not web CSS breakpoints.
- [Fluent](https://fluent2.microsoft.design/layout) for compact tools. Keep related actions closer than unrelated groups.
- [Carbon](https://carbondesignsystem.com/elements/spacing/overview/) for dense data. Use smaller scale steps inside cells and larger ones between regions.
- [Atlassian](https://atlassian.design/foundations/spacing/) for consistent spacing tokens across features.
- [Ant Grid](https://ant.design/components/grid/) for proportional dashboards. Collapse columns when labels or actions no longer fit.

Use ui-component-selection for new controls. Align headings and content to one gutter, align numeric columns, and distinguish one primary action per task. Check empty, error, loading and populated states relevant to the change. Use existing tokens. For a missing value document the constraint and add a reusable token only if needed. Finish with visual-qa.
