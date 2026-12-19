const searchForm = document.getElementById('search-form');
const ingredientsInput = document.getElementById('ingredients');
const statusEl = document.getElementById('status');
const resultsEl = document.getElementById('results');
const resultsGrid = document.getElementById('results-grid');
const detailEl = document.getElementById('detail');
const detailClose = document.getElementById('detail-close');
const detailTitle = document.getElementById('detail-title');
const detailImage = document.getElementById('detail-image');
const detailMeta = document.getElementById('detail-meta');
const detailIngredients = document.getElementById('detail-ingredients');
const detailInstructions = document.getElementById('detail-instructions');
const detailSource = document.getElementById('detail-source');

function isSafeUrl(url) {
  return /^https?:\/\//i.test(String(url));
}

function isQuickMeal(minutes) {
  return typeof minutes === 'number' && minutes > 0 && minutes < 30;
}

function showStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.classList.toggle('is-error', Boolean(isError));
  statusEl.hidden = false;
}

function renderResults(items) {
  resultsGrid.replaceChildren();

  items.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');

    if (typeof item.image === 'string' && item.image) {
      const image = document.createElement('img');
      image.src = item.image;
      image.alt = '';
      card.appendChild(image);
    }

    const title = document.createElement('h3');
    title.textContent = item.title || 'Untitled recipe';
    card.appendChild(title);

    if (isQuickMeal(item.readyInMinutes)) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = 'Quick Meal';
      card.appendChild(badge);
    }

    const used = item.usedIngredientCount || 0;
    const missed = item.missedIngredientCount || 0;
    const missingNames = (item.missedIngredients || [])
      .map((ingredient) => ingredient.name)
      .filter(Boolean);
    const summary = document.createElement('p');
    summary.className = 'summary';
    summary.textContent = `You have ${used} of ${used + missed} ingredients.` +
      (missingNames.length ? ` Missing: ${missingNames.join(', ')}.` : '');
    card.appendChild(summary);

    card.addEventListener('click', () => loadDetail(item.id));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        loadDetail(item.id);
      }
    });

    resultsGrid.appendChild(card);
  });

  resultsEl.hidden = false;
}

function renderDetail(detail) {
  detailTitle.textContent = detail.title || 'Recipe';

  if (typeof detail.image === 'string' && detail.image) {
    detailImage.src = detail.image;
    detailImage.hidden = false;
  } else {
    detailImage.removeAttribute('src');
    detailImage.hidden = true;
  }

  const meta = [];
  if (detail.readyInMinutes) {
    meta.push(`${detail.readyInMinutes} min`);
  }
  if (detail.servings) {
    meta.push(`${detail.servings} servings`);
  }
  detailMeta.textContent = meta.join(' - ');

  const list = document.createElement('ul');
  (detail.extendedIngredients || []).forEach((ingredient) => {
    const item = document.createElement('li');
    const amount = [ingredient.amount, ingredient.unit]
      .filter((value) => value !== null && value !== undefined && value !== '')
      .join(' ');
    const name = ingredient.name || '';
    item.textContent = amount ? `${amount} ${name}` : name;
    list.appendChild(item);
  });
  detailIngredients.replaceChildren(list);

  detailInstructions.textContent = detail.instructions || 'No instructions provided.';

  if (isSafeUrl(detail.sourceUrl)) {
    detailSource.href = detail.sourceUrl;
    detailSource.textContent = 'View original recipe';
    detailSource.hidden = false;
  } else {
    detailSource.removeAttribute('href');
    detailSource.hidden = true;
  }

  detailEl.hidden = false;
  detailEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function loadDetail(id) {
  statusEl.classList.remove('is-error');
  showStatus('Loading recipe...', false);
  detailEl.hidden = true;

  try {
    const response = await fetch(`/api/recipes?id=${encodeURIComponent(id)}`);
    const body = await response.json();
    if (!response.ok || body.error) {
      showStatus(body.error || 'Could not load this recipe.', true);
      return;
    }
    statusEl.hidden = true;
    renderDetail(body);
  } catch (error) {
    showStatus('Could not load this recipe. Please try again.', true);
  }
}

searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const value = ingredientsInput.value.trim();
  if (!value) {
    showStatus('Please enter at least one ingredient.', true);
    return;
  }

  showStatus('Searching for recipes...', false);
  resultsEl.hidden = true;
  detailEl.hidden = true;

  try {
    const response = await fetch(`/api/recipes?ingredients=${encodeURIComponent(value)}`);
    const body = await response.json();
    if (!response.ok || body.error) {
      showStatus(body.error || 'Something went wrong. Please try again.', true);
      return;
    }
    if (!Array.isArray(body) || body.length === 0) {
      showStatus('No recipes found. Try a different combination of ingredients.');
      return;
    }
    statusEl.hidden = true;
    renderResults(body);
  } catch (error) {
    showStatus('Could not reach the recipe service. Please try again.', true);
  }
});

detailClose.addEventListener('click', () => {
  detailEl.hidden = true;
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !detailEl.hidden) {
    detailEl.hidden = true;
  }
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { isSafeUrl, isQuickMeal };
}
