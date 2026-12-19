# Quick Meal Badges and Card Hover Effects - Design

Date: 2026-12-19

## Intent

Make quick recipes easy to spot in the search results and make cards feel responsive to pointer and keyboard interaction.

## Goals

- Recipes with `readyInMinutes` under 30 show a "Quick Meal" badge on their card.
- Cards lift, gain a stronger shadow, and slightly zoom the image on hover and keyboard focus.
- Cook time arrives in the search response without changing the ingredient-first matching.

## Non-goals

- No filter or sort by cook time.
- No badge on the detail panel.
- No change to which recipes Spoonacular returns or how they are ranked.

## Constraints

- `findByIngredients` has no cook time and no `addRecipeInformation` option (verified against the Spoonacular OpenAPI spec).
- `/recipes/informationBulk?ids=...&includeNutrition=false` returns `readyInMinutes` for up to the 12 ids from a search.
- No framework, no build step, no dependencies. Tests still use Node built-ins only.
- Browser code still calls only `/api/recipes`.

## Approaches considered

1. **Bulk lookup in the function (chosen).** One extra `informationBulk` call per search, merging `readyInMinutes` into each mapped result. Keeps ingredient-first matching and costs one extra upstream request.
2. **One detail call per card (rejected).** Up to 12 extra requests per search and fast free-tier quota use.
3. **Swap to `complexSearch` with `addRecipeInformation` (rejected).** One call with cook time but loses the used/missing ingredient matching that defines the app.

## Design

- `api/recipes.js`: after `findByIngredients`, call the bulk endpoint once with the result ids. Build an id-to-cook-time map and pass `readyInMinutes` into `mapSearchItem`. If the bulk call fails or returns malformed data, still return search results with no cook time; the badge simply does not render. Detail mode is unchanged.
- `recipe.js`: export `isQuickMeal(minutes)` for tests. In `renderResults`, add a `<span class="badge">Quick Meal</span>` only when `isQuickMeal(item.readyInMinutes)` is true. Use `textContent` and `document.createElement` as before.
- `style.css`: add `.badge` styling, `.card:hover` and `.card:focus-visible` lift and shadow changes, and a small image scale transform on hover/focus. Keep the existing focus outline.
- Tests: update the search mapping and handler tests for the new field and the second fetch; add `isQuickMeal` assertions and a CSS hover/badge structural check.

## Left to the builder

- Exact test values and CSS declarations are in the plan.
