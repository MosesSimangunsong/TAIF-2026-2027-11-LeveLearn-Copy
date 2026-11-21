---
name: Academic Clarity
colors:
  surface: '#f8f9fd'
  surface-dim: '#d9dade'
  surface-bright: '#f8f9fd'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3f7'
  surface-container: '#edeef2'
  surface-container-high: '#e7e8ec'
  surface-container-highest: '#e1e2e6'
  on-surface: '#191c1f'
  on-surface-variant: '#4a4451'
  inverse-surface: '#2e3134'
  inverse-on-surface: '#eff1f5'
  outline: '#7b7482'
  outline-variant: '#ccc3d3'
  surface-tint: '#6d4baa'
  primary: '#2d0066'
  on-primary: '#ffffff'
  primary-container: '#441f7f'
  on-primary-container: '#b18df2'
  inverse-primary: '#d4bbff'
  secondary: '#7645b2'
  on-secondary: '#ffffff'
  secondary-container: '#be8bfd'
  on-secondary-container: '#4f188a'
  tertiary: '#002901'
  on-tertiary: '#ffffff'
  tertiary-container: '#004104'
  on-tertiary-container: '#2cb82c'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ebdcff'
  primary-fixed-dim: '#d4bbff'
  on-primary-fixed: '#260058'
  on-primary-fixed-variant: '#553290'
  secondary-fixed: '#eedbff'
  secondary-fixed-dim: '#d9b9ff'
  on-secondary-fixed: '#2a0054'
  on-secondary-fixed-variant: '#5d2a98'
  tertiary-fixed: '#78ff6b'
  tertiary-fixed-dim: '#5be151'
  on-tertiary-fixed: '#002201'
  on-tertiary-fixed-variant: '#005306'
  background: '#f8f9fd'
  on-background: '#191c1f'
  surface-variant: '#e1e2e6'
typography:
  headline-lg:
    fontFamily: Nunito Sans
    fontSize: 32px
    fontWeight: '800'
    lineHeight: 40px
  headline-lg-mobile:
    fontFamily: Nunito Sans
    fontSize: 26px
    fontWeight: '800'
    lineHeight: 34px
  headline-md:
    fontFamily: Nunito Sans
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
  headline-sm:
    fontFamily: Nunito Sans
    fontSize: 18px
    fontWeight: '700'
    lineHeight: 24px
  body-lg:
    fontFamily: Nunito Sans
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: Nunito Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
  body-sm:
    fontFamily: Nunito Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Nunito Sans
    fontSize: 16px
    fontWeight: '700'
    lineHeight: 20px
  label-md:
    fontFamily: Nunito Sans
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 18px
  label-sm:
    fontFamily: Nunito Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
  formula-display:
    fontFamily: Space Grotesk
    fontSize: 20px
    fontWeight: '500'
    lineHeight: 28px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.25rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system establishes an approachable, distraction-free, and intellectually encouraging environment for computer science university students studying formal logic and discrete structures. It blends the structural rigor of academia with the engaging tactility of contemporary modern mobile ed-tech. 

The aesthetic is clean, soft-modern, and highly structured:
- **Tone:** Encouraging, scholarly, structured, and confident.
- **Visual Personality:** Soft geometric contours, generous whitespace, crisp mathematical legibility, and high-contrast feedback states.
- **Stylistic Philosophy:** Minimalist foundations layered with gentle depth, pill-shaped tactile controls, and purpose-driven validation accents that demystify abstract symbolic logic.

## Colors

The palette is anchored by deep royal violet tones that symbolize depth and intellectual focus, supported by pastel lavender tints for intermediate interaction states and crisp semantic accents for logical verification.

### Role Tokens & Color Rules
- **Primary (`#441F7F`):** Deep Violet. Used for primary CTA buttons, high-emphasis text, active state borders, and foundational brand framing.
- **Primary Gradient (`#5E2B99` to `#441F7F`):** Linear top-to-bottom or 135-degree angle. Dedicated exclusively to Top App Bars, Hero Progress banners, and Module headers.
- **Interactive Tints:**
  - `Selected Surface`: Soft Lavender `#DDC8FF` for active selection card borders and active chip fills.
  - `Subtle Surface`: Ultra-soft Lavender Tint `#F3EDF7` for selected answer backdrops, inactive progress tracks, and secondary interactive badge containers.
- **Canvas & Surface:**
  - `Screen Canvas`: Pure soft tinted neutral `#F8F9FD`.
  - `Card / Container Surface`: Crisp Pure White `#FFFFFF`.
- **Feedback & Semantics:**
  - `Success / Correct Accent`: Pure Emerald `#1AAD21` (accompanied by `#E8F8EA` background for feedback banners).
  - `Error / Incorrect Accent`: Vibrant Crimson `#D32F2F` (accompanied by `#FDE8E8` background for error banners).
- **Text & Contrast:**
  - `Text Primary`: Deep Ink `#1E1926`.
  - `Text Secondary`: Muted Slate `#656172`.
  - `Text on Violet`: Absolute White `#FFFFFF`.

## Typography

The design system uses **Nunito Sans** for all narrative, instructional, and operational content, providing friendly readability while preserving formal typographic proportions. For mathematical expressions, propositional logic operators ($\neg, \land, \lor, \rightarrow, \leftrightarrow, \forall, \exists$), and truth table headers, a specialized formula token family is specified using **Space Grotesk** to maintain geometric alignment and mono-height glyph symmetry.

### Editorial Guidelines
- Use `headline-lg-mobile` for screen transitions, chapter milestones, and modal hero titles.
- Set question prompts and instructional stems in `headline-sm` with a weight of 700 to distinguish clearly from answer options.
- Logical operators within regular body text must inherit the line-height of `body-lg` to prevent vertical layout shifts.

## Layout & Spacing

A mobile-first fluid layout framework designed around handheld ergonomic zones:
- **Canvas Constraints:** Maximum content width of 480px on larger tablets and foldables, centered horizontally against `#F8F9FD`.
- **Screen Margins:** Fixed 16px (`1rem`) on standard mobile viewports; expanding to 20px (`1.25rem`) on viewports wider than 400px.
- **Vertical Rhythm:** 
  - Standard spacing between successive interactive cards is `space-md` (16px).
  - Component-internal padding uses `space-md` (16px) or `space-lg` (24px) for interactive question targets.
  - Sticky bottom action containers use a fixed safe-area-inset plus `space-md` vertical clearance.

## Elevation & Depth

Visual hierarchy uses a refined ambient shadow system designed for pristine light-mode surfaces, avoiding hard black drop-shadows.

### Elevation Levels
- **Level 0 (Flat Canvas):** `#F8F9FD` background surface. Zero elevation.
- **Level 1 (Card & Modular Surface):** Pure `#FFFFFF` surface accompanied by an ultra-soft, diffused drop shadow:
  - `box-shadow: 0px 4px 12px rgba(0, 0, 0, 0.08);`
  - Used for learning lesson cards, truth table wrappers, and unselected multiple-choice blocks.
- **Level 2 (Active & Floating Targets):** 
  - `box-shadow: 0px 8px 20px rgba(68, 31, 127, 0.12);`
  - Used for selected interactive cards, sticky floating action bars, and modal sheets.
- **Level 3 (Feedback Sheets):**
  - `box-shadow: 0px -4px 24px rgba(0, 0, 0, 0.12);`
  - Used for bottom evaluation drawers that pop upward upon submitting an answer.

## Shapes

The shape system blends generous organic curves for tactile surfaces with rounded pills for controls:
- **Interactive Action Elements:** Standardized to full pills (`border-radius: 9999px` or `30px`).
- **Surface Cards & Question Containers:** Standardized to `16px` (`rounded-lg`) for sub-cards and `24px` (`rounded-xl`) for main module and challenge containers.
- **Progress Bars:** Fully circular caps with continuous rounded bounds.
- **Truth Table Cells:** `8px` internal border radiuses for token highlights within structural grids.

## Components

### Buttons
- **Primary CTA:**
  - Height: Fixed `56px`.
  - Shape: Fully pill-shaped (`border-radius: 30px`).
  - Surface: Solid `#441F7F`.
  - Typography: `label-lg`, pure white `#FFFFFF`, bold weight (700).
  - Pressed State: Transform `scale(0.98)`, background `#351863`.
- **Secondary / Outline Button:**
  - Height: Fixed `56px`.
  - Shape: Fully pill-shaped (`border-radius: 30px`).
  - Surface: Transparent or `#FFFFFF`.
  - Border: 2px solid `#441F7F`.
  - Typography: `label-lg`, color `#441F7F`, bold weight (700).

### Chips & Tags
- **Filter / Category Chips:**
  - Shape: `rounded-full` (`9999px`).
  - Height: `36px`.
  - Padding: `0 16px`.
  - Default: Border 1px solid `#E0DBEC`, background `#FFFFFF`, text `#656172`.
  - Active: Background `#DDC8FF`, border 1px solid `#441F7F`, text `#441F7F` (Weight: 700).

### Question & Option Cards
- **Base Card:** Pure white background `#FFFFFF`, border-radius `16px` to `24px`, shadow `0px 4px 12px rgba(0,0,0,0.08)`. Padding `16px 20px`. Border: 1.5px solid transparent.
- **Selected State:** Background `#F3EDF7`, border `2px solid #441F7F`, shadow `0px 6px 16px rgba(68, 31, 127, 0.10)`.
- **Validated Correct State:** Background `#E8F8EA`, border `2px solid #1AAD21`, text `#1AAD21`.
- **Validated Incorrect State:** Background `#FDE8E8`, border `2px solid #D32F2F`, text `#D32F2F`.

### Input Fields
- Height: `56px`.
- Shape: Rounded `16px`.
- Surface: `#FFFFFF`.
- Border: `1.5px solid #D9D5E2`. Focus state: `2px solid #441F7F` with soft outer glow `rgba(68, 31, 127, 0.15)`.

### Checkboxes & Radio Selectors
- Size: `24px x 24px`.
- Unchecked: 2px solid `#C2BDD0` border, white fill.
- Checked: Fill `#441F7F`, border `#441F7F`, with white centered icon glyph.

### Progress Trackers
- Track Height: Fixed `8px`.
- Shape: Fully pill-shaped (`border-radius: 9999px`).
- Background: Inactive track `#F3EDF7`.
- Fill: Active bar `#441F7F` or linear gradient `#5E2B99` to `#441F7F`.
- Transition: Smooth fluid animation (`ease-out 300ms`).

### Logic Formula Containers
- Dedicated container within challenge cards.
- Background: `#F8F9FD`.
- Border: `1px dashed #D0C9E0`.
- Padding: `16px`.
- Alignment: Center, with `formula-display` font rules for all symbolic statements (e.g., $P \land (Q \lor \neg R)$).