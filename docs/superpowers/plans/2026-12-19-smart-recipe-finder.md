# Smart Recipe Finder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Vercel-deployable, framework-free ingredient-first recipe finder whose Spoonacular key never reaches the browser.

**Architecture:** One Vercel Node function at `api/recipes.js` is the only component that knows the key. It exposes a single GET endpoint with two modes selected by query parameter: search by ingredients or detail by recipe id. It returns small, mapped JSON. Plain `index.html`, `style.css`, and `recipe.js` at the repo root call only `/api/recipes` and render the results and detail panel in the browser.

**Tech Stack:** Static HTML/CSS/JS, Vercel Node.js serverless function (CommonJS, global `fetch`), Node built-in test runner (`node:test`, `node:assert`). No frameworks, no npm dependencies, no build step.

**Spec:** `docs/superpowers/specs/2026-12-19-smart-recipe-finder-design.md`

## Global Constraints

- No framework, no bundler, no build step, no `package.json`, and no npm dependencies.
- The API key is read only from `process.env.SPOONACULAR_API_KEY` inside `api/recipes.js`. It never appears in `index.html`, `style.css`, or `recipe.js`.
- Browser code calls only `/api/recipes`. It never constructs an `api.spoonacular.com` URL.
- Tests use only Node built-ins and run with `node --test tests/recipes.test.js` on Node 18 or newer.
- Vercel reads the key from the `SPOONACULAR_API_KEY` environment variable. `.env` is local reference only and is git-ignored.
- No em dashes in code comments or UI copy. Use a plain hyphen.

## Review Focus

These input classes are implied by the spec but not all covered by a task's own happy-path test. Each is pinned to an owning task below.

1. Empty or whitespace-only ingredient input: expected inline validation and no network request. Pinned in Task 4 step 4.
2. Messy comma input with empty tokens and stray spaces (e.g. `" chicken , , tomato "`): expected normalized list without blanks. Pinned in Task 2 step 1 (`validateQuery` normalization test) and Task 4 step 4.
3. Missing `SPOONACULAR_API_KEY`: expected JSON 500 error and zero upstream calls, never a stack trace to the browser. Pinned in Task 2 step 1.
4. Upstream rate limit or credit exhaustion (Spoonacular 402/429): expected friendly JSON error, not raw upstream HTML. Pinned in Task 2 step 1.
5. Untrusted recipe text such as `<script>` in a title or instructions: expected literal text in the DOM, never executed HTML. Pinned in Task 2 step 1 (`mapDetail` passthrough test) and Task 4 step 4.

Also covered inside Task 2 step 1: a recipe with `instructions: null` or an array, and a non-GET request.

## File Structure

- `api/recipes.js`: the single Vercel handler plus pure validation and mapping helpers exported as properties on the handler function.
- `tests/recipes.test.js`: Node built-in tests for those helpers and for the handler with a stubbed global `fetch`.
- `index.html`: static semantic shell with the search form, status region, results grid, and detail panel.
- `style.css`: responsive, accessible styling for that shell.
- `recipe.js`: all browser events, `/api/recipes` fetches, and DOM rendering using `textContent`.
- `.env`: placeholder key for local reference.
- `.gitignore`: excludes `.env` and Vercel/runtime noise.

## Task 1: Repo hygiene and key placeholder

**Files:**
- Create: `.gitignore`
- Create: `.env`

**Interfaces:**
- Produces: `.gitignore` rule `.env`, guaranteeing the key file cannot be committed.
- Produces: `.env` line `SPOONACULAR_API_KEY=your_api_key_here`.

- [ ] **Step 1: Create `.gitignore`**

Write exactly these entries, one per line: `.env`, `.vercel/`, `node_modules/`, `*.log`, `.DS_Store`.

- [ ] **Step 2: Create `.env`**

Write exactly one line: `SPOONACULAR_API_KEY=your_api_key_here`.

- [ ] **Step 3: Verify the ignore rule works**

Run: `git check-ignore -v .env`
Expected: output showing `.env` matched by `.gitignore`. It must not print an error.

- [ ] **Step 4: Commit**

```bash
git add .gitignore
git commit -m "chore: add env placeholder and ignore rules"
```

`.env` stays untracked by design. Do not force-add it.

## Task 2: Serverless Spoonacular proxy

**Files:**
- Create: `api/recipes.js`
- Test: `tests/recipes.test.js`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `module.exports = handler`, with `handler.validateQuery`, `handler.mapSearchItem`, and `handler.mapDetail` attached.
- Produces search JSON shape: array of `{ id, title, image, usedIngredientCount, missedIngredientCount, missedIngredients: [{ name, amount, unit }], usedIngredients: [{ name }] }`.
- Produces detail JSON shape: `{ id, title, image, readyInMinutes, servings, sourceUrl, instructions, extendedIngredients: [{ name, amount, unit }] }`.
- Consumed by Task 4 through `GET /api/recipes?ingredients=...` and `GET /api/recipes?id=...`.

- [ ] **Step 1: Write the failing tests in `tests/recipes.test.js`**

Use `node:test` and `node:assert/strict`. Require `handler` from `../api/recipes.js`. Define a small `mockRes()` helper that records `statusCode` and body and supports chained `status(code).json(body)`. Restore `globalThis.fetch` in a `finally` block in every test that stubs it. Write these named tests and assertions:

- `test('validateQuery normalizes messy comma input')`: `validateQuery({ ingredients: ' chicken , , tomato ' })` deep-equals `{ mode: 'search', ingredients: 'chicken,tomato' }`.
- `test('validateQuery rejects empty input')`: `validateQuery({ ingredients: '   ' })` returns an object with a `status` of `400` and a non-empty `error` string.
- `test('validateQuery rejects a non-numeric id')`: `validateQuery({ id: 'abc' })` returns `status` `400`.
- `test('validateQuery accepts a numeric id')`: `validateQuery({ id: '123' })` deep-equals `{ mode: 'detail', id: '123' }`.
- `test('mapSearchItem returns only the safe fields')`: given an upstream item with extra keys and `missedIngredients`/`usedIngredients`, the result deep-equals the search JSON shape above, with each missed ingredient mapped to exactly `{ name, amount, unit }` and each used ingredient to exactly `{ name }`.
- `test('mapDetail normalizes null instructions')`: `instructions: null` becomes `instructions: ''`, and all other fields follow the detail JSON shape.
- `test('mapDetail joins array instructions and preserves untrusted text')`: an array of instruction strings becomes one string joined by `\n\n`, and a title containing `<script>alert(1)</script>` is present unchanged in the returned `title` (safety is enforced by the browser renderer in Task 4, not here).
- `test('handler returns 500 and skips upstream when the key is missing')`: delete `process.env.SPOONACULAR_API_KEY`, stub `globalThis.fetch` to flip a `called` flag, call `handler({ method: 'GET', query: { ingredients: 'chicken' } }, res)`, assert `statusCode` is `500`, `called` is `false`, and the body is JSON with an `error` string. Restore the env var and fetch.
- `test('handler maps a successful ingredient search')`: set the key to `'test-key'`, stub fetch to capture the URL and return `{ ok: true, json: async () => [upstreamItem] }`, assert `statusCode` is `200`, the captured URL starts with `https://api.spoonacular.com/recipes/findByIngredients` and contains `apiKey=test-key`, `ingredients=chicken`, `number=12`, `ranking=2`, and `ignorePantry=true`, and the body equals `[mapSearchItem(upstreamItem)]`.
- `test('handler maps a successful detail request')`: stub fetch to return one upstream detail object, assert the URL starts with `https://api.spoonacular.com/recipes/123/information` and contains `apiKey=test-key`, and the body equals `mapDetail(upstreamDetail)`.
- `test('handler returns a friendly 502 on upstream rate limiting')`: stub fetch to return `{ ok: false, status: 429 }`, assert `statusCode` is `502` and the body has an `error` string that does not contain the word `undefined`.
- `test('handler rejects non-GET methods')`: call `handler({ method: 'POST', query: {} }, res)` and assert `statusCode` is `405`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tests/recipes.test.js`
Expected: FAIL because `../api/recipes.js` does not exist yet.

- [ ] **Step 3: Implement `api/recipes.js`**

Write a CommonJS module exporting one async `function handler(req, res)`. Requirements, in order:

- Emit every response as `res.status(code).json(body)` so the test mock can record both parts. Set `Content-Type: application/json` on every response.
- If `req.method !== 'GET'`, respond `405` with `{ error: 'Method not allowed' }`.
- Define and export `validateQuery(query)` returning exactly one of: `{ mode: 'detail', id }`, `{ mode: 'search', ingredients }`, or `{ error, status: 400 }`. A numeric `id` is `/^\d+$/`. Normalization for search is: split on commas, trim each token, drop empty tokens, join with commas. Reject when nothing remains or the joined string exceeds 500 characters.
- If validation returned an error, respond with its `status` and `{ error }`.
- If `process.env.SPOONACULAR_API_KEY` is missing or blank, respond `500` with `{ error: 'Server is missing SPOONACULAR_API_KEY' }` and make no fetch call.
- Build the upstream URL with `new URL()` or a template string using `encodeURIComponent` for the key and ingredients. Search path: `/recipes/findByIngredients` with `apiKey`, `ingredients`, `number=12`, `ranking=2`, `ignorePantry=true`. Detail path: `/recipes/${id}/information` with `apiKey` and `includeNutrition=false`. Use the global `fetch` (Node 18+).
- If the upstream response is not ok, respond `502` with a fixed friendly message that includes the upstream status number but no upstream body.
- Define and export `mapSearchItem(item)` and `mapDetail(item)` to produce exactly the JSON shapes in the Interfaces block. For `mapDetail`, convert `instructions` to a string: use `''` for null/undefined, join an array with `\n\n`, otherwise keep the string. Include `image` even when empty.
- For search, respond `200` with `(await upstream.json()).map(mapSearchItem)`. For detail, respond `200` with `mapDetail(await upstream.json())`.
- Wrap the fetch and mapping in `try/catch`; on error respond `502` with `{ error: 'Could not reach Spoonacular' }`.
- Attach the helpers: `module.exports = handler; module.exports.validateQuery = validateQuery; module.exports.mapSearchItem = mapSearchItem; module.exports.mapDetail = mapDetail;`

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tests/recipes.test.js`
Expected: PASS, all 12 tests green.

- [ ] **Step 5: Commit**

```bash
git add api/recipes.js tests/recipes.test.js
git commit -m "feat: add serverless Spoonacular proxy"
```

## Task 3: Static shell and styling

**Files:**
- Create: `index.html`
- Create: `style.css`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: element IDs `search-form`, `ingredients`, `hint`, `status`, `results`, `results-grid`, `detail`, `detail-close`, `detail-title`, `detail-image`, `detail-meta`, `detail-ingredients`, `detail-instructions`, `detail-source`, consumed by Task 4.

- [ ] **Step 1: Create `index.html`**

Write a valid HTML5 document with `lang="en"`, a viewport meta, title `Smart Recipe Finder`, and `<link rel="stylesheet" href="style.css">`. Body structure, in order:

- `<header>` with an `<h1>Smart Recipe Finder</h1>` and a short tagline telling users to enter ingredients they already have.
- `<main>` containing: `<form id="search-form">` with `<label for="ingredients">`, `<input id="ingredients" type="text" required placeholder="chicken, tomato, spinach" autocomplete="off">`, and `<button type="submit">Find recipes</button>`; `<p id="hint">` with a sample input; `<p id="status" role="status" aria-live="polite" hidden>`; `<section id="results" hidden>` containing `<h2>` and `<div id="results-grid" class="grid">`; `<section id="detail" class="detail" hidden aria-live="polite">` containing `<button id="detail-close" type="button" aria-label="Close recipe details">`, `<h2 id="detail-title">`, `<img id="detail-image" alt="" hidden>`, `<p id="detail-meta">`, `<div id="detail-ingredients">`, `<div id="detail-instructions">`, and `<a id="detail-source" target="_blank" rel="noopener noreferrer">`.
- `<footer>` crediting Spoonacular.
- `<script src="recipe.js" defer></script>` just before `</body>`.

Every state container (`status`, `results`, `detail`, `detail-image`) starts with the `hidden` attribute.

- [ ] **Step 2: Create `style.css`**

Use a small `:root` block of CSS variables for color, radius, and shadow. Style: a centered max-width page container with padding; a header with a subtle accent; the search form as a flex row that wraps on narrow screens with a clear focus-visible outline on input and button; `.grid` as `display: grid` with `grid-template-columns: repeat(auto-fill, minmax(240px, 1fr))` and a gap; `.card` with image, title, and a muted summary area; `.detail` as a bordered panel with a readable max-width for ingredients and instructions; `#status` with distinct muted, error, and empty treatments via classes. Add one `@media (max-width: 600px)` block that stacks the form and reduces padding. Use only system font stacks so there is no network font dependency.

- [ ] **Step 3: Verify the shell in a browser**

Open `index.html` directly in a browser. Confirm: the page renders with no console errors; the form, hint, and footer are visible; `status`, `results`, and `detail` are hidden; tabbing gives a visible focus ring on the input and button; the layout is readable at a 375px viewport and at 1280px. Note that live fetches cannot work from `file://`, so only layout is checked here.

- [ ] **Step 4: Commit**

```bash
git add index.html style.css
git commit -m "feat: add static finder shell and styles"
```

## Task 4: Browser logic and end-to-end behavior

**Files:**
- Create: `recipe.js`
- Modify: `index.html` only if the `defer` script tag from Task 3 step 1 is missing.

**Interfaces:**
- Consumes: all element IDs listed in Task 3.
- Consumes: search JSON array and detail JSON object from Task 2.
- Produces: a working page where users search by ingredients and open recipe details, with no key or Spoonacular URL in the source.

- [ ] **Step 1: Create `recipe.js`**

Write plain browser JavaScript (no modules, no imports). Requirements:

- Cache the DOM elements by ID once at the top.
- On `#search-form` `submit`, call `preventDefault()`. Read `#ingredients`.value, trim it, and if empty show a status message and return without fetching.
- Set `#status` to a loading message, hide `#results` and `#detail`, then `fetch('/api/recipes?ingredients=' + encodeURIComponent(value))`.
- Parse JSON in a `try/catch`. If the response is not ok or the body has an `error`, show `body.error` or a generic message in `#status` and stop. If the array is empty, show a no-results message.
- Render each result as a button-like `<article class="card">` with an `<img>` (only when `image` is a non-empty string, otherwise skip it), an `<h3>` title, and a summary line such as `You have 2 of 3 ingredients. Missing: salt, pepper.` Build nodes with `document.createElement` and set all text with `textContent`. Never assign server data to `innerHTML`.
- Attach a click handler to each card that calls `loadDetail(id)`.
- Define `loadDetail(id)` to fetch `/api/recipes?id=` + `encodeURIComponent(id)`, handle errors the same way, then fill `#detail-title`, `#detail-image` (set `src` and unhide only when non-empty), `#detail-meta` (ready time and servings), `#detail-ingredients` as a list, `#detail-instructions` as text with line breaks preserved via CSS `white-space: pre-line`, and `#detail-source` with its `href` and label. Unhide `#detail` and scroll it into view.
- `#detail-close` hides `#detail`. An `Escape` keydown also hides it.

- [ ] **Step 2: Verify no key or direct API URL leaks**

Run: `grep -nE "SPOONACULAR_API_KEY|api\.spoonacular\.com" index.html style.css recipe.js`
Expected: no matches. If there are matches, remove them before continuing.

- [ ] **Step 3: Verify end to end in a browser**

Provide a real key as the Vercel environment variable and start a local Vercel dev server (`vercel dev`), then open the local URL. Confirm all of the following:

- Submitting `chicken, tomato` shows a loading state, then a grid of cards with titles and images.
- Submitting blank or spaces shows the inline validation message and makes no request (watch the Network tab).
- Submitting ` chicken , , tomato ` still returns results.
- A query with no matches shows the no-results message, not an empty section.
- Clicking a card fills the detail panel with title, ingredients, and instructions, and Close and Escape both hide it.
- Temporarily clearing the key shows the JSON error message in the status area with no stack trace.
- A recipe title containing `<script>` would render as visible text, not execute (verified by inspecting how `textContent` is used in `recipe.js`).
- The browser Network tab shows requests only to `/api/recipes`, never to Spoonacular.

- [ ] **Step 4: Commit**

```bash
git add recipe.js
git commit -m "feat: add ingredient search and recipe detail UI"
```

## Execution Handoff

After this plan is reviewed and approved, the next step is implementation. Native execution in this session is recommended because the four tasks are small, sequential, and share only the JSON shapes pinned in the Interfaces blocks.
