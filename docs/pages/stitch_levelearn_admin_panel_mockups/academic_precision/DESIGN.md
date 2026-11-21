---
name: Academic Precision
colors:
  surface: '#f9f9ff'
  surface-dim: '#d2daf0'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f1f3ff'
  surface-container: '#e8edff'
  surface-container-high: '#e0e8fe'
  surface-container-highest: '#dbe2f8'
  on-surface: '#131c2b'
  on-surface-variant: '#454655'
  inverse-surface: '#283041'
  inverse-on-surface: '#edf0ff'
  outline: '#757686'
  outline-variant: '#c5c5d7'
  surface-tint: '#384cdd'
  primary: '#1c33c8'
  on-primary: '#ffffff'
  primary-container: '#3c50e0'
  on-primary-container: '#d9dbff'
  inverse-primary: '#bcc2ff'
  secondary: '#006686'
  on-secondary: '#ffffff'
  secondary-container: '#8ed8fd'
  on-secondary-container: '#005f7d'
  tertiary: '#005706'
  on-tertiary: '#ffffff'
  tertiary-container: '#00720c'
  on-tertiary-container: '#73f966'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dfe0ff'
  primary-fixed-dim: '#bcc2ff'
  on-primary-fixed: '#000c61'
  on-primary-fixed-variant: '#172fc5'
  secondary-fixed: '#c0e8ff'
  secondary-fixed-dim: '#86d0f4'
  on-secondary-fixed: '#001f2b'
  on-secondary-fixed-variant: '#004d66'
  tertiary-fixed: '#78ff6b'
  tertiary-fixed-dim: '#5be151'
  on-tertiary-fixed: '#002201'
  on-tertiary-fixed-variant: '#005306'
  background: '#f9f9ff'
  on-background: '#131c2b'
  surface-variant: '#dbe2f8'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
  code-inline:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 1rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system defines an authoritative, high-clarity academic administration interface engineered for university-level computer science faculties. The visual language blends the rigor of technical software with the crisp modularity of modern enterprise dashboards. It emphasizes operational clarity, rapid cognitive scanning, and dense data legibility to minimize administrative friction for lecturers, lab coordinators, and department heads.

The overall design movement sits firmly in **Corporate / Modern** with a refined, technical utility edge. Key tenets:
- **Structural Integrity:** Strong geometric alignment with deliberate contrasts between the dark navigation rail and pristine white canvas panels.
- **Frictionless Legibility:** High data density balanced by disciplined white space and low-saturation backgrounds.
- **Academic Reliability:** Calibrated status tokens and sharp input boundaries that communicate system accuracy, precision, and state permanence.

## Colors

The palette establishes clear visual hierarchy between global navigation, interactive workspace components, and status markers:

- **Primary Interaction (`#3C50E0`):** Applied exclusively to intentional user actions—primary CTA buttons, active tab indicators, focus rings, and active inline text links.
- **Secondary Accent (`#80CAEE`):** Utilized for analytical accents, progress bars, chart metrics, and soft selection states.
- **Brand Mark / Identity (`#1AAD21`):** A sharp emerald reserved for the sidebar monogram 'L' and verified institutional badges.
- **Chrome & Navigation Shell:**
  - Sidebar Canvas: `#1C2434`
  - Sidebar Typography / Inactive States: `#DEE4EE`
  - Sidebar Hover / Active Item Container: `#333A48`
  - Top Navigation Bar: `#FFFFFF` with `#E2E8F0` bottom divider
- **Workspace Canvas & Surfaces:**
  - Workspace Base Background: `#F1F5F9`
  - Content Cards / Panel Surfaces: `#FFFFFF`
  - Structural Borders & Hairlines: `#E2E8F0`
- **Text Palette:**
  - Headings & Primary Metadata: `#1C2434`
  - Body Text, Secondary Labels & Helper Text: `#64748B`
  - Disabled / Tertiary Text: `#94A3B8`
- **Functional Semantics (Alerts & Status Badges):**
  - **Success:** `#219653` solid on `#2196531A` (10% tint background)
  - **Warning:** `#FFA70B` solid on `#FFA70B1A` (10% tint background)
  - **Danger:** `#D34053` solid on `#D340531A` (10% tint background)

## Typography

Typography relies on **Plus Jakarta Sans** across all structural levels, providing contemporary geometric clarity and exceptional tabular readability. Code-adjacent metadata, repository paths, and terminal commands utilize **JetBrains Mono**.

- **Page Titles & Headers (`headline-xl`, `headline-lg`):** Strict 24–28px sizing set in bold weight at `#1C2434`, ensuring definitive orientation without excessive vertical footprint.
- **Body & Inputs (`body-md`, `body-lg`):** Default standard body text sits at 14px (`body-md`) and 16px (`body-lg`) set in `#64748B` to reduce visual fatigue during prolonged grade entry or course configuration.
- **Labels & Micro-data (`label-md`, `label-sm`):** Set in 600 semi-bold for badge statuses, table column headers, and form field titles, guaranteeing sharp visual anchors across complex multi-column layouts.

## Layout & Spacing

The layout is built upon an admin workspace structure:
- **Left Navigation Rail:** Persistent 280px sidebar locked to the viewport height. On viewports below 1024px, the sidebar collapes into an off-canvas drawer.
- **Top Header Bar:** Fixed 64px height (`#FFFFFF`) with a 1px border-bottom (`#E2E8F0`). Housing search, notification status, and the right-aligned lecturer profile module.
- **Content Canvas:** A 12-column fluid grid system seated on `#F1F5F9`. Gutters remain constant at 24px (`1.5rem`), while horizontal canvas margins scale from 32px (`2rem`) on wide desktop viewports down to 16px (`1rem`) on compact displays.
- **Rhythm & Stacking:** Page level header sections maintain a 24px bottom margin to the primary data canvas. Dashboard cards use internal content padding of 24px (`1.5rem`) for standard analytics and 16px (`1rem`) for dense tabular layouts.

## Elevation & Depth

Visual hierarchy is maintained through structured borders complemented by minimal, surgical drop shadows to maintain a flat, professional data density:

- **Base Cards & Modules:** 1px solid border (`#E2E8F0`) over `#FFFFFF` with an ambient shadow: `0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03)`.
- **Active / Elevated Popovers & Dropdowns:** 1px solid border (`#E2E8F0`) with a medium shadow: `0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -2px rgba(0, 0, 0, 0.04)`.
- **Modals & Drawers:** Deep overlay depth: `0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)`.
- **Top Header Bar:** No drop shadow by default; clear plane separation is achieved exclusively through the 1px solid `#E2E8F0` divider line against the `#F1F5F9` canvas.

## Shapes

The interface embraces a balanced shape geometry designed for technical software:

- **Cards & Data Modules:** 8px radius (`0.5rem`) balancing clean modular segmentation without appearing overtly playful.
- **Buttons, Form Inputs, & Dropdowns:** Unified 8px radius (`0.5rem`) creating visual continuity between trigger actions and entry fields.
- **Status Badges & Pills:** 4px radius (`0.25rem`) to maintain compact, razor-sharp tags within high-density data tables.
- **Avatars & Interactive Icon Triggers:** Circular (`9999px`) for lecturer profile photos and utility status indicators.

## Components

### Global Header & Navigation
- **Sidebar Shell:** Dark navy background (`#1C2434`). Top section contains the brand logo featuring an angled emerald monogram 'L' (`#1AAD21`) alongside bold white typography (`#FFFFFF`). Nav items sit on an 8px radius with 12px horizontal padding: inactive text at `#DEE4EE`, active state using `#333A48` background with an active left edge accent or white text.
- **Top App Header:** 64px fixed height in pure `#FFFFFF`. Contains breadcrumbs or search on the left, and the lecturer profile suite on the right: 36px circular avatar, lecturer full name (`#1C2434`, 14px bold), and department role (`#64748B`, 12px regular).

### Buttons
- **Primary:** Background `#3C50E0`, text `#FFFFFF`, 8px radius, height 40px (padding: 0 18px), font-weight 600. Hover: `#2E40C7`. Focus-visible: 2px ring offset with `#3C50E0`.
- **Secondary / Outline:** Background `#FFFFFF`, 1.5px border `#E2E8F0`, text `#1C2434`. Hover: background `#F8FAFC`, border `#CBD5E1`.
- **Danger:** Background `#D34053`, text `#FFFFFF`. Hover: `#BD2B3E`.

### Form Fields & Inputs
- **Text Inputs & Selects:** Height 42px, background `#FFFFFF`, 8px radius, 1.5px crisp border `#E2E8F0`, typography 14px `#1C2434`, placeholder `#94A3B8`.
- **Focus State:** 1.5px border transitions to `#3C50E0` with an ambient glow (`box-shadow: 0 0 0 3px rgba(60, 80, 224, 0.12)`).
- **Labels:** 14px Semi-bold (`#1C2434`), stacked with 6px bottom spacing to the input.

### Status Badges & Chips
- **Container:** Inline-flex, height 24px, padding 0 10px, 4px corner radius, font-size 12px, font-weight 600.
- **Success (Enrolled, Active):** Background `rgba(33, 150, 83, 0.1)`, text `#219653`.
- **Warning (Pending, Review Required):** Background `rgba(255, 167, 11, 0.1)`, text `#FFA70B`.
- **Danger (Failed, Expired):** Background `rgba(211, 64, 83, 0.1)`, text `#D34053`.

### Cards & Data Panels
- **Structure:** Surface `#FFFFFF`, 1px border `#E2E8F0`, 8px corner radius.
- **Card Header:** Height 56px, horizontal padding 24px, border-bottom 1px solid `#E2E8F0`, displaying 16px bold title (`#1C2434`).

### Data Tables
- **Header Cell:** Height 44px, background `#F8FAFC`, text `#64748B`, 12px font-size, 600 weight, uppercase with 0.05em letter-spacing.
- **Body Row:** Height 52px, surface `#FFFFFF`, border-bottom 1px solid `#E2E8F0`, hover state background `#F1F5F9`. Cell text 14px (`#1C2434`).