# Quick Meal Badges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a "Quick Meal" badge on recipe cards under 30 minutes and add hover/focus effects to cards.

**Architecture:** The serverless function already searches by ingredients. After that search it makes one bulk recipe-information request for the result ids and merges `readyInMinutes` into each mapped card. The browser renders a badge from that field and handles all visual polish in CSS. No new endpoint or dependency.

**Tech Stack:** Plain HTML/CSS/JS, Vercel Node CommonJS function, Node built-in test runner (`node:test`, `node:assert`).

**Spec:** `docs/superpowers/specs/2026-12-19-quick-meal-badges-design.md`

## Global Constraints

- No framework, no bundler, no build step, no `package.json`, no npm dependencies.
- Browser code still calls only `/api/recipes`; no API key or Spoonacular URL in browser files.
- `findByIngredients` has no `addRecipeInformation` option; cook time comes only from `/recipes/informationBulk`.
- A failed or malformed bulk response must still return usable search results.
- Tests use only Node built-ins and run with `node --test tests/*.test.js`.
- No em dashes in code or UI copy. Use a plain hyphen.

## Review Focus

These conditions are implied by the spec but are not all on the happy path. Each is pinned to an owning task below.

1. Bulk lookup fails or is rate limited: expected search results still returned, with no badge and no error shown to the user. Pinned in Task 1 step 1.
2. Exactly 30 minutes: expected no badge, because the rule is strictly under 30. Pinned in Task 2 step 1.
3. Missing or null cook time: expected no badge and no `undefined` text in the card. Pinned in Task 1 step 1 (`mapSearchItem` with no minutes) and Task 2 step 1.
4. Empty search results: expected no bulk request at all. Pinned in Task 1 step 1.
5. Keyboard users: expected the same lift and shadow treatment on focus as on hover, with the existing focus outline preserved. Pinned in Task 2 step 1 (CSS structural check).

---

## Task 1: Add cook time to search results

**Files:**
- Modify: `api/recipes.js`
- Test: `tests/recipes.test.js`

**Interfaces:**
- Consumes: existing `handler`, `validateQuery`, `mapSearchItem`; existing search response from `findByIngredients`.
- Produces: `mapSearchItem(item, readyInMinutes)` returning the prior search shape plus `readyInMinutes`.
- Produces: each search result carries `readyInMinutes` when the bulk lookup succeeds; undefined when it does not. Consumed by Task 2.

- [ ] **Step 1: Write the failing tests in `tests/recipes.test.js`**

Update and add these tests, using the existing `mockRes()` and stubbing pattern:

- Update `test('mapSearchItem returns only the safe fields')` so the expected object also has `readyInMinutes: undefined`.
- Add `test('mapSearchItem includes cook time when provided')`: `mapSearchItem(upstreamItem, 25)` has `readyInMinutes` equal to `25`.
- Update `test('handler maps a successful ingredient search')` so the fetch stub branches on the URL: `findByIngredients` returns `[upstreamItem]`, and `informationBulk` records its URL and returns `[{ id: 1, readyInMinutes: 25 }]`. Keep all existing URL assertions for the search call. Add assertions that the bulk URL starts with `https://api.spoonacular.com/recipes/informationBulk`, contains `apiKey=test-key`, `ids=1`, and `includeNutrition=false`, and that `res.body` deep-equals `[handler.mapSearchItem(upstreamItem, 25)]` and `res.body[0].readyInMinutes === 25`.
- Add `test('handler still returns results when bulk lookup fails')`: search fetch returns `[upstreamItem]`, bulk fetch returns `{ ok: false, status: 429 }`. Assert `statusCode` is `200`, body length is `1`, and `res.body[0].readyInMinutes` is `undefined`.
- Add `test('handler skips bulk lookup when search is empty')`: search fetch returns `[]`, bulk fetch flips a `calledBulk` flag. Assert `statusCode` is `200`, body is `[]`, and `calledBulk` is `false`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/recipes.test.js`
Expected: FAIL, because `mapSearchItem` ignores the new argument and no bulk call is made.

- [ ] **Step 3: Implement the bulk lookup in `api/recipes.js`**

- Change the signature to `mapSearchItem(item, readyInMinutes)` and add `readyInMinutes: readyInMinutes` to the returned object.
- In search mode only, after the first successful fetch and before mapping, if the results array is non-empty, call `fetch` once more with `https://api.spoonacular.com/recipes/informationBulk?apiKey=<key>&ids=<comma-joined ids>&includeNutrition=false` using `encodeURIComponent` for both values. Use `Promise.all` nowhere; this is one call.
- Build `cookTimes` as a `Map` from id to numeric `readyInMinutes`, ignoring missing ids and non-numeric values. Wrap the bulk call and mapping in its own `try/catch` that falls back to an empty `Map`.
- Map results with `items.map((item) => mapSearchItem(item, cookTimes.get(item.id)))`.
- Leave detail mode and all other response behavior unchanged.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/recipes.test.js`
Expected: PASS, all 15 tests green.

- [ ] **Step 5: Commit**

```bash
git add api/recipes.js tests/recipes.test.js
git commit -m "feat: include cook time in ingredient search results"
```

## Task 2: Badge and hover/focus effects

**Files:**
- Modify: `recipe.js`
- Modify: `style.css`
- Test: `tests/ui.test.js`

**Interfaces:**
- Consumes: `item.readyInMinutes` from Task 1 search results.
- Produces: `isQuickMeal(minutes)` exported from `recipe.js` for tests, and a `.badge` element on qualifying cards.

- [ ] **Step 1: Write the failing tests in `tests/ui.test.js`**

- Add `test('isQuickMeal is true only for positive cook times under 30')` asserting: `isQuickMeal(25)` and `isQuickMeal(29)` are `true`; `isQuickMeal(30)`, `isQuickMeal(31)`, `isQuickMeal(0)`, `isQuickMeal(undefined)`, and `isQuickMeal(null)` are `false`. Import `isQuickMeal` beside `isSafeUrl` from `../recipe.js`.
- Add `test('cards have hover and focus treatments')` asserting the css text contains: a `.card:hover, .card:focus-visible` rule with `transform: translateY(-4px)` and `box-shadow`, a `.badge` rule, and `.card img` with `transition`.
- Add `test('reduced motion disables card transforms')` asserting the css contains a `@media (prefers-reduced-motion: reduce)` block that sets `transform: none` for `.card:hover, .card:focus-visible`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/ui.test.js`
Expected: FAIL, because `isQuickMeal` is not exported and the CSS rules do not exist.

- [ ] **Step 3: Implement badge rendering in `recipe.js`**

- Define `function isQuickMeal(minutes)` returning `true` only when `typeof minutes === 'number'`, `minutes > 0`, and `minutes < 30`.
- In `renderResults`, immediately after appending the title element, if `isQuickMeal(item.readyInMinutes)` is true create a `<span class="badge">`, set `textContent = 'Quick Meal'`, and append it to the card.
- Extend the existing conditional export to `module.exports = { isSafeUrl, isQuickMeal };`

- [ ] **Step 4: Implement the visual effects in `style.css`**

- Add `transition: transform 160ms ease, box-shadow 160ms ease` to `.card` and `transition: transform 160ms ease` to `.card img`.
- Add a combined `.card:hover, .card:focus-visible` rule with `transform: translateY(-4px)`, a stronger `box-shadow`, and `border-color: var(--accent)`. Keep the existing `.card:focus-visible` outline rule intact.
- Add `.card:hover img, .card:focus-visible img` with `transform: scale(1.04)`.
- Add a `.badge` rule with a compact accent background, white uppercase text, small font size, and `align-self: flex-start`.
- Add `@media (prefers-reduced-motion: reduce)` with `.card, .card img { transition: none; }` and `.card:hover, .card:focus-visible { transform: none; }` and `.card:hover img, .card:focus-visible img { transform: none; }`.

- [ ] **Step 5: Run the full suite to verify it passes**

Run: `node --test tests/*.test.js`
Expected: PASS, all 20 tests green (15 API, 5 UI).

- [ ] **Step 6: Verify no key or direct API URL leaks**

Run: `grep -nE "SPOONACULAR_API_KEY|api\.spoonacular\.com" index.html style.css recipe.js`
Expected: no matches.

- [ ] **Step 7: Commit**

```bash
git add recipe.js style.css tests/ui.test.js
git commit -m "feat: add quick meal badges and card hover effects"
```

## Execution Handoff

Native execution in this session is preserved from the previous plan. After review, the same fresh whole-branch reviewer checks the new range.
