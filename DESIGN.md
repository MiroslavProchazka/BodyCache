# BodyCache web design

Open [the shared UI contract](docs/design-system.md) and [the theme](tailwind.config.js) before editing a web screen. The native app has a separate implementation. Preserve the dark, one-handed workout flow and English labels. A person logging a set should see the next action without searching.

## Layout and tokens

- Use AppShell. Keep one centered column capped at max-w-md (28rem) at every width, including an unfolded screen. Below that cap, let content shrink and wrap. Never stretch a workout row into a desktop dashboard. Use the same axis for the heading, cards and footer.
- Use px-gutter (1.375rem) and py-4. Use gap-2 for related controls, gap-3 inside rows and my-6 between sections. At the default size these are 22, 16, 8, 12 and 24 CSS pixels respectively. The 22px edge is intentional.
- Use rounded-control, min-h-touch, text-caption for metadata, text-control for controls and text-base for inputs. Keep icon targets at least 48 × 48 CSS pixels. Use tabular numerals for changing values. Keep labels readable at larger system sizes.
- Use the existing ink, surface and inset layers. Reserve accent on ink or ink on accent for emphasis. Use labels alongside status colors. Keep visible keyboard focus and at least 4.5:1 for normal text.
- Reuse shared components. No new arbitrary spacing, radius, font size, color or control dimensions in utilities, inline styles or CSS. If an existing token cannot express a repeated need, add a named theme value and explain the constraint here. Preserve computed geometry such as virtual list offsets and safe areas.
- Example: Plans uses one New plan action above BottomNav. Use FloatingAction for persistent actions. An empty Library can place Create exercise inside its explanatory card. Preserve focus and state on resize.

## Acceptance

Run `npm run qa:design` on a clean local test server with the project Playwright browser installed. Keep port 4173 free. Tests use synthetic data with relay sync disabled. See [visual QA](.agents/skills/visual-qa/SKILL.md) for the review steps.

- Inspect Today, Plans and Library at 320×568, 390×844, 360×800, 840×900, 768×1024 and 1440×900. The two foldable probes are approximations. The Plans resize checks cover navigation and preservation of an unsaved plan name. All run in mobile Chromium at different CSS sizes.
- The design test measures shell overflow, navigation alignment, action spacing, button color contrast and target geometry. Navigation tests cover populated state, timer, pause, short height and resume. Screenshots in test-results are evidence, not pixel comparisons. Copy the baseline out before rerunning.
- Extend coverage to the changed route and its states. Inspect the screenshots and check keyboard focus, large text, loading, errors, reduced motion and offline use as applicable. Verify physical keyboards, hinges and insets on hardware before claiming device coverage.
