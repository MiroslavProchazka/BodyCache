# BodyCache shared UI

Use the shared components for new screens. Existing feature-specific layouts can migrate independently. Visible labels remain in English.

## Color and type

The shared palette lives in `tailwind.config.js`. Text uses opaque colors so a secondary label remains legible over cards and inputs.

| Use                      | Tailwind utilities                                    | Example                                |
| ------------------------ | ----------------------------------------------------- | -------------------------------------- |
| Canvas, surface, inset   | `bg-ink`, `bg-surface`, `bg-inset`                    | Page, confirmation sheet, search field |
| Reading order            | `text-white`, `text-soft`, `text-muted`, `text-faint` | Heading, body, metadata, overline      |
| Primary action           | `bg-accent text-ink`                                  | Start workout, Save                    |
| Secondary action         | `bg-surface text-soft` or `text-accent`               | Pause, Add exercise                    |
| Completed                | `text-success` with a check and label                 | Completed set                          |
| Verified record          | `text-pr` with a trophy and label                     | Personal record                        |
| Destructive confirmation | `bg-danger text-ink`                                  | Discard                                |

Calculated foreground contrast is 9.27:1 on the primary action, 9.15:1 on destructive confirmation, and 5.60:1 for faint text on the inset surface. These figures assume the solid color pairs above. Recheck contrast after adding translucent overlays or opacity.

Use the system font and `tnum` for changing digits. Use `text-base` for inputs, `text-control` for actions and `text-caption` for metadata. `HeroStat` wraps its unit and chip row when space is tight. `BarWeek` uses the activity flag independently from lifted volume.

## Layout contract

```text
AppShell
  main (vertical scroll parent)
    RestoreSyncBanner
    current route
  footer
    RestTimerBar       when running or complete
    FloatingAction     supplied by the current route
    ResumeBar          tab roots except Today
    BottomNav          tab roots only
    device safe area
```

- Wrap content in `px-gutter py-4`. Default gutter is 22 px. Use `gap-2` for grouped controls, `gap-3` within rows, and `my-6` between sections.
- Supply a single `FloatingAction` with `ActionPill` or paired buttons. It renders in the footer through a React portal and unmounts with the route. Outside the shell it renders inline. For form submission, explicitly associate a submit button with its form by ID, since the footer sits outside the page's DOM subtree.
- Let the shell reserve space. No fixed bottom offsets, gradient covers or extra page padding for the footer are needed. Keep `main` as the virtualized lists' scroll parent. Very short viewports allow the actions above navigation to scroll.
- Today owns its continue action. Other tabs offer one safe resume target. Discard requires opening the workout and confirming.
- Use `rounded-control` and `min-h-touch` for buttons. Icon-only controls need a visible focus ring, an accessible name, and a 48 × 48 px target at the default font size. Use `aria-pressed` for toggle state. Pair every status color with text or an icon.
- For dangerous changes use `ConfirmSheet`. Use toasts for short feedback and keep errors that require a decision visible in the page.

## Regression checks

- `src/shared/components/AppShell.test.tsx` checks action cleanup, paused session routing, countdown controls, viewport resizing, filter states, recovery messaging and zero-volume days.
- `e2e/navigation.spec.ts` starts a workout and timer, pauses the session, and checks Plans and Library at widths of 320, 390 and 430 px. It checks click targets, vertical separation and plan icon labels. A reduced-height viewport exercises the plan editor.
- On a phone, also check the native keyboard, safe areas in portrait and landscape, large text, reduced motion and keyboard-only navigation. A resized browser viewport cannot reproduce all these conditions.
