# Smart Recipe Finder - Design

Date: 2026-12-19

## Intent

Build a small static web app that finds recipes from ingredients the user already has. It must be deployable to Vercel with no framework and no build step, and the Spoonacular API key must stay server-side.

## Goals

- User enters a comma-separated list of ingredients and gets recipe suggestions ranked by how many of those ingredients are used.
- Each result shows a title, image, and a short "you have X of Y / missing ..." summary.
- Clicking a result shows full detail (instructions, ingredient list, ready time, source link).
- One Vercel serverless function is the only component that talks to Spoonacular, using `SPOONACULAR_API_KEY` from the environment.
- A `.env` file documents the key name with a placeholder; `.gitignore` keeps `.env` out of git.

## Non-goals / anti-goals

- No accounts, saved recipes, shopping lists, or persistence.
- No diet / cuisine / max-time filter UI in this version.
- No framework, bundler, npm dependencies, or build step.
- No key or key-bearing URL ever present in browser code or network requests to the browser.

## Constraints

- Vercel static site at repo root plus functions under `api/`.
- Frontend is plain HTML/CSS/JS (`index.html`, `style.css`, `recipe.js`).
- Function is Node.js CommonJS so it runs on Vercel with zero configuration and no `package.json` needed.
- Spoonacular endpoints used: `GET /recipes/findByIngredients` and `GET /recipes/{id}/information`.

## Approaches considered

1. **Ingredient-first search (chosen).** `findByIngredients` with the user's ingredients; detail via `recipes/{id}/information`. Matches the "use what's in my fridge" meaning of Smart Recipe Finder. Smallest UI and one endpoint.
2. **Filter-driven search (rejected for v1).** `complexSearch` with diet/meal-type/time filters. Familiar but does not use pantry contents.
3. **Both modes (rejected for v1).** Doubles the UI and request handling for little first-version value.

## Design

- `api/recipes.js` exports one Vercel handler. It reads the key from `process.env.SPOONACULAR_API_KEY`. Two request shapes share the function: no `id` means search by `ingredients`; an `id` means fetch detail. It validates input, calls Spoonacular with `fetch`, maps the response to a small safe JSON shape, and returns JSON with CORS-safe headers. Missing key or upstream failure returns a clean JSON error and appropriate status.
- `index.html` has a hero/header, an ingredient input with a Search button, a results grid, a detail panel, a loading state, and an empty/error state.
- `recipe.js` owns all DOM events and fetches. It calls only `/api/recipes?ingredients=...` and `/api/recipes?id=...`. It renders cards and the detail panel, and never constructs a Spoonacular URL or reads a key.
- `style.css` is plain responsive CSS: mobile-first single column, wider grid on larger screens, visible focus styles, and a clean card-based layout.
- `.env` contains `SPOONACULAR_API_KEY=your_api_key_here`. `.gitignore` contains `.env` (and common noise) so the key cannot be committed.

## Left to the builder

- Exact file contents and function details are in the implementation plan.
- The user supplies a real key locally or as a Vercel environment variable before live API calls will succeed.
