# Design rules

Brand: **Bloom** by Subupee Infotech. Store name, contact details and brand colours live in `lib/brand.js`; demo data in `lib/data/`, data access in `lib/services/`, shared UI in `components/ui/` (styles in `app/bloom.css`).

Use these so every new page matches. Tokens live in `app/store.css` (`:root`) and `app/globals.css`.

## Colour
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #F3F0EE | #121211 | Page background |
| `--surface` | #FCFBFA | #1C1C1B | Panels, cards, drawers |
| `--card` | #FFFFFF | #262624 | Chips and buttons on top of images |
| `--ink` | #141413 | #F3F0EE | Text, dark buttons, outlines |
| `--line` | #E3DED9 | #33322F | Borders and dividers |
| `--orange` | #F37338 | #FF7A45 | Accent: eyebrow dots, active states, progress |
| `--brand-1` / `--brand-2` / `--brand-mid` | #E5487A / #F7A23B / #EE6F55 | same | Bloom petals logo, gradients, confetti only. Set per store in `lib/brand.js` |

## Type (Sofia Sans)
- Display `.display` / `.mega`: 500 weight, line-height 1, letter-spacing -0.02em
- Section title `.mega.sm`: clamp(40px, 5vw, 72px)
- Eyebrow: 13px, 700, uppercase, 0.06em tracking, preceded by an 8px orange dot
- Body 16–18px; small 13px

## Spacing
4 · 8 · 16 · 24 · 40 · 64 px (`--sp-1` … `--sp-6`). Sections use 96px vertical padding.

## Radius
- 16px small (thumbnails, inputs use 20px)
- 32px cards and drawers
- 64px large panels (benefits, deal, festive)
- 999px pills: buttons, chips, the nav bar, stadium images

## Motion
- Ease: `cubic-bezier(.2,.7,.2,1)` (`--ease`)
- Reveal: fade + 48px rise over 0.9s, staggered 80–120ms
- Hover: images scale 1.04–1.08 over 0.6–0.8s; buttons pull toward the cursor
- Everything respects `prefers-reduced-motion`

## Components
Buttons `.btn` + `.btn-dark` / `.btn-outline` (`.sm`, `.big`), round icon buttons `.icon-btn`,
product card `components/ProductCard.js`, icons `components/Icon.js` (24px grid, 1.6 stroke).
