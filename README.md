# Skillpath — Framer Code Component

A complete, production-quality landing page for the fictional learning platform
**Skillpath**, built as a single Framer Code Component. It fetches live course
data from the provided API, handles every loading / error / empty / success
state, and formats prices per the region endpoint.

```
SkillpathLandingPage.tsx   ← THE Framer Code Component (paste into Framer)
src/framer-stub.ts         ← local "framer" module stand-in (preview only)
src/main.tsx               ← local preview entry point
index.html, vite.config.ts, tsconfig.json, package.json  ← preview tooling
```

The component itself lives in **one file**: `SkillpathLandingPage.tsx`.
Everything else in this repo exists only to type-check and preview that file in
a browser outside of Framer.

---

## Live API (used by the component)

| Endpoint | Purpose |
| --- | --- |
| `GET https://syncsphere-hiv6.onrender.com/assignment/course-data` | Course list (5–10 courses, count varies per request) |
| `GET https://syncsphere-hiv6.onrender.com/assignment/country-code` | Region: `{"country_code": "IN"}` or `{"country_code": "US"}` |

Both endpoints intentionally fail roughly 1 in 3 requests (404 / 500 / network
errors / malformed bodies). The component treats that as a normal condition.

Notes:

- Both requests are plain browser `fetch()` calls — GET only, no auth.
- The API runs on Render's free tier, so the first request after idle can take
  20–40s to wake up (cold start). The component allows up to 20s per request
  and shows skeleton cards while waiting; the **Try again** button performs a
  fresh request.

---

## Price logic

- `country_code === "IN"` → uses `pricePaise` / 100, formatted with
  `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })`
  → `199900` paise renders as **₹1,999**.
- `country_code === "US"` → uses `priceUsdCents` / 100, formatted with
  `Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })`
  → `3999` cents renders as **$39.99**.
- If the country endpoint fails (or returns an unsupported code), the courses
  still render and prices fall back to **INR**, with a subtle notice:
  *"Couldn't detect your region — showing prices in INR."* A country failure
  never hides working courses.

---

## How to use in Framer

1. Open your Framer project and add a **Code** file:
   `+` → *Code* → *New component* (or open an existing code file).
2. Delete the starter code, then paste the entire contents of
   `SkillpathLandingPage.tsx`.
3. Close the code editor. The component appears in the Insert panel as
   **Skillpath Landing Page** — drag it onto the canvas.
4. In the right panel you get two property controls (both functional):
   - **Accent color** — brand color for buttons, badges and highlights.
   - **Card radius** — border radius of the course cards.

The component is browser-only (no SSR dependencies): all fetching happens in
`useEffect` after mount. No `framer` Fetch component, no Node APIs, no extra
npm packages.

---

## How to preview locally (optional)

The repo includes a minimal Vite harness so you can see the component running
against the real API:

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

`vite.config.ts` aliases `framer` → `src/framer-stub.ts` so the component
compiles outside Framer. This stub is **not** part of the Framer component —
Framer provides the real `framer` module.

```bash
npm run build      # type-checks (tsc --noEmit) then builds
```

---

## Component architecture

```
SkillpathLandingPage (default export + addPropertyControls)
 ├── Hero                 — brand nav (Courses / About / Contact, smooth scroll), headline, one CTA that scrolls to #courses
 ├── CoursesSection       — heading, search + sort toolbar, and the state machine:
 │    ├── LoadingSkeleton — 6 shimmer cards (shown while fetching; never a blank page)
 │    ├── ErrorState      — friendly message + "Try again" (performs a new GET)
 │    ├── EmptyState      — "No courses available right now." (when API returns [])
 │    ├── NoResultsState  — shown when search/sort filters match nothing
 │    └── CourseCard      — category, name, 2-line-clamped description, price, Refundable badge
 ├── AboutSection         — intro + three feature cards (Practical Learning, Industry-Focused Courses, Learn Anytime, Anywhere)
 ├── ContactSection       — intro + Get in Touch button + email / phone / location rows
 └── Footer               — About / Courses / Contact (smooth scroll) + © 2026 Skillpath
```

State managed at the top level: `courses`, `countryCode`, `loading`, `error`,
`countryError`, `search`, `sort`. A shared `fetchJson` helper adds a timeout
and abort support; an `AbortController` is kept per attempt and aborted on
retry/unmount, so stale requests never update state after unmount.

Courses render dynamically with `.map()` — there is no fixed card count, and an
empty array is handled. The grid is CSS Grid with 3 columns (≥1024px),
2 columns (640–1023px), 1 column (<640px), verified from 320px up to 1920px.

Optional features included: client-side search (course name, description,
category) and price sorting (Default / Low→High / High→Low) that respects the
currently displayed currency.

## Verification checklist

- [x] Course + country endpoints correct, GET only, no auth
- [x] Dynamic render via `.map()` — verified live with 5, 6, 7, 8, 9 and 10 courses
- [x] INR (₹1,999 from 199900 paise) and USD ($39.99 from 3999 cents) formatting
- [x] Country failure → INR fallback + notice, courses still shown
- [x] Loading skeleton / error + retry / empty / success states
- [x] Descriptions clamped to 2 lines, long names don't overflow
- [x] No horizontal overflow at 320px; 3/2/1 column grid
- [x] Working property controls: accentColor, cardRadius
- [x] No hardcoded course data, no raw paise/cents, no console spam
