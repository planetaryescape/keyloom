# The website editor's key card stayed invisible after a click

Status: fixed on `feat/website-and-docs` (PR #426), 2026-12-22, by reloading the frame once. The workaround is still in `site/src/pages/try.astro`.

BK clicked a key on the landing page and it was only highlighted. The card had opened but stayed at opacity 0.

Cause: the landing page loads `/try/` in a lazy frame. Chrome reuses the frame's first, empty window for the page it loads later. `performance.now()` then counts from when the landing page opened, but `document.timeline` counts from when `/try/` loaded. Motion starts its animations at `performance.now()`, so the card waited for as long as the visitor had spent above the frame. After 12 seconds there, the two clocks were 12.2 seconds apart.

Fix: in a frame, `/try/` reloads itself once before it draws anything. The reload gets a new window, and the clocks agree to within about 30 ms. The card then shows 0.08 to 0.16 seconds after a click, including after a page refresh and after coming back with the Back button.

The app is not affected, because it does not run in a frame.

To check it, wait at least 10 seconds at the top of the landing page before you scroll down and click a key. A quick test hides the fault.

The reload can go when Chrome gives the frame a new window, or when Motion takes its start time from `document.timeline`.
