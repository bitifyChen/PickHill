---
name: pickleball-admin-uiux
description: Define, implement, or review the pickleball operations admin. Use for admin layout, booking calendar, order list, drawers, forms, status actions, pricing, catalog management, permissions, loading states, errors, or mobile admin behavior.
---

# Pickleball admin UI/UX

Optimize for quick, low-error daily operations. Keep the visual language related to the public brand, but prioritize density, state clarity, and repeatable workflows over editorial composition.

## Information architecture

- Keep a desktop sidebar and a compact mobile top bar with an off-canvas menu.
- Calendar and orders are available to admin and staff. Venues, add-ons, equipment, closures, and special dates are admin-only.
- Route unauthorized staff back to the booking calendar and never rely on hidden navigation as the security boundary.

## Booking calendar and drawer

- Select a venue before rendering the month.
- Every day always shows exactly three rows: morning 09:00-12:00, afternoon 14:00-17:00, evening 18:00-21:00.
- Each row clearly distinguishes available, blocked, unconfirmed, unpaid, confirmed, and completed.
- Clicking an available row opens the new-booking drawer with venue, date, slot, and calculated price prefilled.
- Clicking an occupied row opens the booking detail. Clicking a closure shows its reason; only admin may remove it.
- Keep desktop calendar cells scannable. On narrow screens, allow contained horizontal scrolling instead of crushing seven columns.

## Forms and pricing

- Name and phone are required. Email, LINE name, and notes are optional.
- Add-ons use checkboxes; equipment uses quantity inputs. Always show unit and subtotal meaning.
- A quote item without an agreed amount keeps the booking in unconfirmed.
- Show system subtotal, final total, discount, holiday source, and pricing snapshot. Admin total overrides require a reason.
- Use TWD integers and Asia/Taipei dates. Never recalculate stored snapshots after catalog changes.

## Status, roles, and safety

- Normal flow is unconfirmed to unpaid to confirmed to completed. Staff may void only the first three states.
- Admin can make an exceptional status correction only with a visible reason field.
- Re-enabling a void booking must reacquire the occupancy lock. Surface conflict errors beside the current workflow.
- Booking and occupancy changes remain in one Firestore transaction. Do not replace the deterministic occupancy ID with a query-only check.
- Do not expose customer information outside authenticated admin routes.

## System states and accessibility

- Every page needs loading, empty, permission, sync fallback, transaction conflict, and Firebase error states appropriate to the action.
- Use text plus color for status. Keep form labels persistent and error text specific.
- Keep dialogs and drawers keyboard usable, close controls labeled, and mobile actions reachable without horizontal form overflow.
- Verify admin and staff behavior on desktop and mobile, including route guards and disabled accounts.
