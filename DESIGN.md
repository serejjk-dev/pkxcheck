# PKX design system

The design rules for PKX. The code and its tests follow this file.

## Idea

An inspection instrument. The one object on screen is the key: hidden or visible.

Signature element: **key layers** `address → hash → public key`.
- A hidden layer is a dense hatched plate.
- A revealed layer: the plate slides away once (400–500 ms) and shows the real key characters.
- This is the only noticeable animation in the product. With `prefers-reduced-motion` it is instant.
- The same element is the logo and appears on the share card.

## Tokens

Dark is the default theme, light is required. The page follows `prefers-color-scheme`; there is no toggle.

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` | #101418 | #F4F6F8 | page |
| `surface` | #171D23 | #FFFFFF | panels, input |
| `line` | #2A333D | #D5DCE3 | 1 px borders, dividers |
| `text` | #E8EDF2 | #131A21 | body, headings |
| `muted` | #93A1AF | #55636F | secondary text |
| `exposed` | #FFB02E | #8A5300 | key visible |
| `hidden` | #7FB2D9 | #1F5F8B | key not revealed |
| `error` | #FF7A70 | #B3261E | errors, failed checks |

- Color carries status meaning only. No decorative color.
- A status always has three signals: color, icon shape, text.
- The Check button inverts text/bg.

## Status

| Code | Label | Shape |
|---|---|---|
| `EXPOSED_FUNDED` | Key public · funds here | filled circle, `exposed` |
| `EXPOSED_EMPTY` | Key public · empty (EVM: no native balance) | ring with dot, `exposed` |
| `NOT_REVEALED` | Not revealed on-chain | open ring, `hidden` |
| `INCONCLUSIVE` | Can’t tell | half-filled circle, `muted` |
| `ERROR` | Check failed | square with cross, `error` |

Never use “safe” or “secure” in a verdict.

## Type

- IBM Plex Sans for the interface. IBM Plex Mono only for addresses, hashes, keys and amounts.
- Scale: 13 / 15 / 17 / 22 / 32 px. Body is 15.
- `font-variant-numeric: tabular-nums` for numbers.
- Sentence case everywhere (the plan's copy wins over Title Case guidelines).
- Addresses: monospace, groups of 4, middle truncated, click copies the full value.

## Layout

- 4 px spacing step. Radii: 4 px (fields, buttons), 8 px (panels). One rule, applied everywhere.
- 1 px borders instead of shadows. `line` is for dividers only: it is below 3:1, so control boundaries (inputs, secondary buttons) use `muted` (WCAG 1.4.11; tested in `tests/unit/design/tokens.test.ts`).
- Column 720 px; with the details panel 1120 px (list left, details right). Mobile: accordion.
- Results are a list of rows, riskiest first. Not a grid of cards. One status glyph per row; the label next to it is text only.
- Key layer cells read as data, not inputs: a bottom rule, no box. The revealed key gets a 2 px `exposed` rule.
- “What to do” is open by default when the verdict needs action.
- Rows: line 1 glyph, address, amount; line 2 status label, chain (`BTC` / `6 networks`). Input order while checking, riskiest first once all are done (no jumping rows).
- The reveal plays once per result; reopening a row shows the key directly (`data-instant`). The end state is a plain CSS rule, the animation only plays the way there.
- The input grows with its content (`field-sizing: content`, capped); Safari keeps 3 rows and manual resize.
- EVM addresses group as `0x db94 fd82 …`.
- Home page is the tool. No hero.

## Copy

Verb + object, short sentences, no metaphors, no fear. No em dashes in product copy.

## Banned

Purple-blue gradients, glow, glassmorphism, 3D coins, shields and locks, matrix rain, emoji in UI, three feature cards, “AI-powered” badges, invented reviews or counters, urgency timers, red panic screens, “Secure your future”.

## Technical constraints

- CSP `style-src 'self'`: no inline `style` attributes or `<style>` in exported HTML (the build fails on them). Styles live in CSS files; React `style` props are only allowed on client-rendered elements.
- No third-party scripts or fonts at runtime; fonts are self-hosted via `next/font`.
- Dialog is a native `<dialog>` (showModal): Radix Dialog's scroll lock injects a `<style>` element that the CSP blocks.
- Primitives: Radix (Accordion, Tooltip, Tabs), restyled to these tokens; written directly on Radix instead of through the shadcn CLI, which would add packages the project doesn't otherwise need. Icons: lucide-react, stroke 1.5, few.
- Radix Tabs and an open Accordion emit inline `style` during server rendering. Use them only in client-rendered UI (results appear after a check) or wrap them in `ClientOnly`.
- Single reveal animation is CSS (no `motion` package): it needs no JS and stays out of the bundle.

## Review

`pnpm build && pnpm design:shots` (and `pnpm home:shots` for the check screen) screenshots `/design` at 375, 768 and 1440 px in both themes into `.design-shots/` and fails on console errors, CSP violations or serious/critical axe findings. `PARTS=1` also saves one image per section.

## Share card

1600×900, drawn on a canvas in the browser (`src/features/share/card.ts`), never uploaded. Always the dark palette.
Shows only: number checked, number with a public key (exposed count in `exposed` color), one key-layer bar per address (address and hash as solid `line` blocks, the key as amber when public, hatched `hidden` when not revealed, hatched `muted` when unknown), a text legend, the domain and the date (UTC, no time). "Example data" when it is.
Never: addresses, balances, keys, txids, or whether funds are left. `tests/unit/share/card.test.ts` records every `fillText` and fails on anything else.
Post on X is a text-only intent URL with the same counts; the user attaches the image.
