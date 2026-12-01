---
name: pickleball-public-uiux
description: Define, implement, or review the Traditional Chinese public-facing pickleball brand site. Use for HomeView, public navigation, venue storytelling, pricing, photography, responsive layout, dark mode, motion, accessibility, or public copy.
---

# Pickleball public UI/UX

Build a calm premium retreat, not a generic sports landing page. The reference feeling is Hoshino Resorts TOMAMU: immersive photography, generous negative space, English and Chinese title contrast, and asymmetric editorial rhythm.

## Brand foundations

- Lock the public site to a white background and light color scheme. Use deep graphite for text, pale blue-gray for neutral sections, and court forest green as the only brand accent. The admin may still follow the system color scheme.
- Use self-hosted Cormorant Garamond for short English display labels. Use the Noto Sans TC system stack for Traditional Chinese.
- Keep image and large container radii at 16px, controls at 10px, and primary CTAs as pills.
- Prefer clear editorial copy. Avoid inflated marketing language, excessive uppercase labels, em dashes, fake testimonials, fake metrics, and decorative dashboard UI.
- Public brand content stays in source configuration. Do not add a CMS without a product requirement.

## Layout and imagery

- Start with a full-viewport photographic hero. Keep the hero focused on one message and one LINE contact action.
- Alternate wide photography and restrained text blocks. Use deliberate asymmetry while keeping a clear reading order.
- Show the venue, three time slots, add-on experiences, equipment, LINE inquiry, location, and contact information.
- Use real production assets or approved AI-generated scene images. Keep meaningful alt text, explicit dimensions, AVIF/WebP sources, and lazy loading below the fold.
- State that AI-generated launch imagery is illustrative until replaced by venue photography.
- Keep public asset URLs compatible with Vite `BASE_URL` for GitHub Pages subpaths.

## Interaction and responsive behavior

- Keep the public experience light and verify AA text contrast on its white and pale neutral surfaces.
- Animate only opacity and transform. Use IntersectionObserver and honor `prefers-reduced-motion`.
- Preserve keyboard focus visibility, semantic landmarks, labels, and touch targets of at least 40px.
- On mobile, place hero content near the bottom, collapse navigation intentionally, stack pricing rows cleanly, and keep text away from image focal points.
- Do not display live availability or allow visitor booking in version one. LINE is the only public conversion path.

## Review checklist

- Confirm weekday morning and afternoon show NT$3,750, weekday evening NT$5,000, and holiday slots NT$5,000.
- Test 320px mobile, tablet, desktop, reduced motion, keyboard navigation, History Router deep links, and the GitHub Pages base path.
- Replace or mark all placeholder brand details before production launch.
