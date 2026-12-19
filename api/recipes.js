const BASE_URL = 'https://api.spoonacular.com/recipes';

function validateQuery(query) {
  const params = query || {};

  if (params.id !== undefined && params.id !== null && params.id !== '') {
    const id = String(params.id);
    if (!/^\d+$/.test(id)) {
      return { error: 'Invalid recipe id', status: 400 };
    }
    return { mode: 'detail', id };
  }

  if (typeof params.ingredients !== 'string') {
    return { error: 'Provide ingredients or a recipe id', status: 400 };
  }

  const ingredients = params.ingredients
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(',');

  if (!ingredients) {
    return { error: 'Provide at least one ingredient', status: 400 };
  }
  if (ingredients.length > 500) {
    return { error: 'Ingredient list is too long', status: 400 };
  }

  return { mode: 'search', ingredients };
}

function mapIngredient(item) {
  return { name: item.name, amount: item.amount, unit: item.unit };
}

function mapSearchItem(item) {
  return {
    id: item.id,
    title: item.title,
    image: item.image,
    usedIngredientCount: item.usedIngredientCount,
    missedIngredientCount: item.missedIngredientCount,
    missedIngredients: (item.missedIngredients || []).map(mapIngredient),
    usedIngredients: (item.usedIngredients || []).map((ingredient) => ({ name: ingredient.name })),
  };
}

function instructionText(instructions) {
  if (instructions === null || instructions === undefined) {
    return '';
  }
  if (Array.isArray(instructions)) {
    return instructions.join('\n\n');
  }
  return String(instructions);
}

function mapDetail(item) {
  return {
    id: item.id,
    title: item.title,
    image: item.image,
    readyInMinutes: item.readyInMinutes,
    servings: item.servings,
    sourceUrl: item.sourceUrl,
    instructions: instructionText(item.instructions),
    extendedIngredients: (item.extendedIngredients || []).map(mapIngredient),
  };
}

async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const params = validateQuery(req.query);
  if (params.error) {
    return res.status(params.status).json({ error: params.error });
  }

  const key = process.env.SPOONACULAR_API_KEY;
  if (!key || !String(key).trim()) {
    return res.status(500).json({ error: 'Server is missing SPOONACULAR_API_KEY' });
  }

  let url;
  if (params.mode === 'detail') {
    url = `${BASE_URL}/${encodeURIComponent(params.id)}/information?apiKey=${encodeURIComponent(key)}&includeNutrition=false`;
  } else {
    url = `${BASE_URL}/findByIngredients?apiKey=${encodeURIComponent(key)}&ingredients=${encodeURIComponent(params.ingredients)}&number=12&ranking=2&ignorePantry=true`;
  }

  try {
    const upstream = await fetch(url);
    if (!upstream.ok) {
      return res.status(502).json({ error: `Spoonacular request failed with status ${upstream.status}` });
    }
    const data = await upstream.json();
    if (params.mode === 'detail') {
      return res.status(200).json(mapDetail(data));
    }
    const items = Array.isArray(data) ? data : [];
    return res.status(200).json(items.map(mapSearchItem));
  } catch (error) {
    return res.status(502).json({ error: 'Could not reach Spoonacular' });
  }
}

module.exports = handler;
module.exports.validateQuery = validateQuery;
module.exports.mapSearchItem = mapSearchItem;
module.exports.mapDetail = mapDetail;
