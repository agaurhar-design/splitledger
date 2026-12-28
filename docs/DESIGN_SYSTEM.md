# SplitLedger Design System (Anti-AI-Slop Standards)

This UI intentionally avoids common AI-generated dashboard clichés:

## What We Banned
- No purple/indigo/cyan neon gradients or glowing blurred blobs.
- No glassmorphism cards floating on generic dark-mode backgrounds.
- No cookie-cutter 3-column SaaS feature grids or centered "Supercharge your workflow" hero slogans.
- No fake testimonials, placeholder metrics, or emoji-spam labels.
- No monospace fonts on currency amounts (we use proportional sans-serif with `tabular-nums`).

## Intentional Aesthetic: Warm Architectural Ledger
- **Palette**:
  - Canvas: `#F6F5F1` (warm archival paper)
  - Surface: `#FFFFFF` (crisp sheet)
  - Hairline Border: `#E4E2DC`
  - Primary Ink: `#141413`
  - Secondary Ink: `#5C5A55` (WCAG AA contrast >6:1)
  - Owed-to-you: `#0F766E` (calm forest teal)
  - You-owe: `#B45309` (restrained burnt amber/terracotta)
- **Typography**:
  - Display: **Instrument Serif** (used sparingly for editorial page headings)
  - UI & Data: **IBM Plex Sans** with `font-variant-numeric: tabular-nums` on every monetary figure
- **Alignment & Density**:
  - All currency figures are strictly right-aligned so decimal points stack vertically.
  - Transactions grouped under crisp sticky date headers (`Today`, `Yesterday`, `Mon, Mar 2`).
  - Subtle `150ms` transitions for drawer/modal interactions only.
  - Purposeful empty states with clear explanations and a single direct action.
