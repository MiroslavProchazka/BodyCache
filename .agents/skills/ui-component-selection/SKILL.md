---
name: ui-component-selection
description: Choose or reuse a web UI component before building a control, importing a widget or adding a frontend dependency. Skip purely visual adjustments.
---

Read DESIGN.md, search shared components and existing call sites, inspect installed dependencies and the lockfile. Prefer an existing component or accessible native control. If neither meets the interaction requirements, shortlist only the relevant candidates for the current framework.

| Need                                       | React candidates                                  |
| ------------------------------------------ | ------------------------------------------------- |
| Transient feedback or command menu         | sonner or cmdk                                    |
| One-time code                              | input-otp                                         |
| Changing metrics                           | @number-flow/react                                |
| Carousel or reorder                        | embla-carousel-react or @dnd-kit/core             |
| Calendar or file intake                    | react-day-picker or react-dropzone                |
| Headless table or anchored overlay         | @tanstack/react-table or @floating-ui/react       |
| Accessible primitives or editable patterns | Radix UI or shadcn/ui                             |
| Optional animation                         | Motion or React Bits with reduced motion fallback |

Verify the exact package, license, maintenance, advisories, compatibility, transitive and bundle cost, keyboard and touch behavior, offline operation and data flows before adopting. Review copied code like any dependency. Do not execute generators from the catalog. Keep files local unless upload is required. Provide keyboard alternatives to drag, accessible names for icons and persistent recovery for errors.

Record the chosen component, one rejected alternative and why. Adapt through project tokens. Avoid adding another theme. Test focus, cancellation and relevant failure states. For example, reuse a project confirmation sheet for destructive actions instead of a transient toast.
