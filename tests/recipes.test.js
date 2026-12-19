const test = require('node:test');
const assert = require('node:assert/strict');

const handler = require('../api/recipes.js');

function mockRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(body) {
      res.body = body;
      return res;
    },
  };
  return res;
}

function restoreKey(value) {
  if (value === undefined) {
    delete process.env.SPOONACULAR_API_KEY;
  } else {
    process.env.SPOONACULAR_API_KEY = value;
  }
}

const upstreamItem = {
  id: 1,
  title: 'Chicken Soup',
  image: 'https://img.example/1.jpg',
  usedIngredientCount: 2,
  missedIngredientCount: 1,
  usedIngredients: [{ name: 'chicken', amount: 1, unit: 'lb', extra: 'ignored' }],
  missedIngredients: [{ name: 'salt', amount: 1, unit: 'tsp', extra: 'ignored' }],
  unusedIngredients: [],
  likes: 5,
};

const upstreamDetail = {
  id: 1,
  title: '<script>alert(1)</script> Cake',
  image: 'https://img.example/1.jpg',
  readyInMinutes: 30,
  servings: 4,
  sourceUrl: 'https://example.com/recipe',
  instructions: 'Mix. Bake.',
  extendedIngredients: [{ name: 'flour', amount: 2, unit: 'cup', extra: 'ignored' }],
  nutrition: { calories: 500 },
};

test('validateQuery normalizes messy comma input', () => {
  assert.deepEqual(handler.validateQuery({ ingredients: ' chicken , , tomato ' }), {
    mode: 'search',
    ingredients: 'chicken,tomato',
  });
});

test('validateQuery rejects empty input', () => {
  const result = handler.validateQuery({ ingredients: '   ' });
  assert.equal(result.status, 400);
  assert.equal(typeof result.error, 'string');
  assert.notEqual(result.error, '');
});

test('validateQuery rejects a non-numeric id', () => {
  const result = handler.validateQuery({ id: 'abc' });
  assert.equal(result.status, 400);
});

test('validateQuery accepts a numeric id', () => {
  assert.deepEqual(handler.validateQuery({ id: '123' }), { mode: 'detail', id: '123' });
});

test('mapSearchItem returns only the safe fields', () => {
  assert.deepEqual(handler.mapSearchItem(upstreamItem), {
    id: 1,
    title: 'Chicken Soup',
    image: 'https://img.example/1.jpg',
    usedIngredientCount: 2,
    missedIngredientCount: 1,
    missedIngredients: [{ name: 'salt', amount: 1, unit: 'tsp' }],
    usedIngredients: [{ name: 'chicken' }],
    readyInMinutes: undefined,
  });
});

test('mapSearchItem includes cook time when provided', () => {
  assert.equal(handler.mapSearchItem(upstreamItem, 25).readyInMinutes, 25);
});

test('mapDetail normalizes null instructions', () => {
  const result = handler.mapDetail({ ...upstreamDetail, instructions: null });
  assert.equal(result.instructions, '');
  assert.deepEqual(result.extendedIngredients, [{ name: 'flour', amount: 2, unit: 'cup' }]);
  assert.equal(result.title, upstreamDetail.title);
});

test('mapDetail joins array instructions and preserves untrusted text', () => {
  const result = handler.mapDetail({ ...upstreamDetail, instructions: ['Step one.', 'Step two.'] });
  assert.equal(result.instructions, 'Step one.\n\nStep two.');
  assert.equal(result.title, '<script>alert(1)</script> Cake');
});

test('handler returns 500 and skips upstream when the key is missing', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  delete process.env.SPOONACULAR_API_KEY;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return { ok: true };
  };
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(called, false);
    assert.equal(typeof res.body.error, 'string');
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

test('handler maps a successful ingredient search', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SPOONACULAR_API_KEY = 'test-key';
  let capturedUrl;
  let capturedBulkUrl;
  globalThis.fetch = async (url) => {
    if (String(url).includes('informationBulk')) {
      capturedBulkUrl = url;
      return { ok: true, json: async () => [{ id: 1, readyInMinutes: 25 }] };
    }
    capturedUrl = url;
    return { ok: true, json: async () => [upstreamItem] };
  };
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(capturedUrl.startsWith('https://api.spoonacular.com/recipes/findByIngredients'), true);
    assert.equal(capturedUrl.includes('apiKey=test-key'), true);
    assert.equal(capturedUrl.includes('ingredients=chicken'), true);
    assert.equal(capturedUrl.includes('number=12'), true);
    assert.equal(capturedUrl.includes('ranking=2'), true);
    assert.equal(capturedUrl.includes('ignorePantry=true'), true);
    assert.equal(capturedBulkUrl.startsWith('https://api.spoonacular.com/recipes/informationBulk'), true);
    assert.equal(capturedBulkUrl.includes('apiKey=test-key'), true);
    assert.equal(capturedBulkUrl.includes('ids=1'), true);
    assert.equal(capturedBulkUrl.includes('includeNutrition=false'), true);
    assert.deepEqual(res.body, [handler.mapSearchItem(upstreamItem, 25)]);
    assert.equal(res.body[0].readyInMinutes, 25);
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

test('handler still returns results when bulk lookup fails', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SPOONACULAR_API_KEY = 'test-key';
  globalThis.fetch = async (url) => {
    if (String(url).includes('informationBulk')) {
      return { ok: false, status: 429 };
    }
    return { ok: true, json: async () => [upstreamItem] };
  };
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].readyInMinutes, undefined);
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

for (const stalledPhase of ['fetch', 'JSON parsing']) {
  test(`handler returns recipe cards when bulk ${stalledPhase} stalls`, { timeout: 5000 }, async () => {
    const previousKey = process.env.SPOONACULAR_API_KEY;
    const previousFetch = globalThis.fetch;
    process.env.SPOONACULAR_API_KEY = 'test-key';
    const stalled = new Promise(() => {});
    let bulkSignal;
    let parsingStarted = false;
    globalThis.fetch = async (url, options) => {
      if (!String(url).includes('informationBulk')) {
        return { ok: true, json: async () => [upstreamItem] };
      }
      bulkSignal = options?.signal;
      if (stalledPhase === 'fetch') {
        return stalled;
      }
      return {
        ok: true,
        json() {
          parsingStarted = true;
          return stalled;
        },
      };
    };
    try {
      const res = mockRes();
      await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
      assert.equal(bulkSignal.aborted, true);
      assert.equal(parsingStarted, stalledPhase === 'JSON parsing');
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, [handler.mapSearchItem(upstreamItem)]);
    } finally {
      restoreKey(previousKey);
      globalThis.fetch = previousFetch;
    }
  });
}

test('handler skips bulk lookup when search is empty', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SPOONACULAR_API_KEY = 'test-key';
  let calledBulk = false;
  globalThis.fetch = async (url) => {
    if (String(url).includes('informationBulk')) {
      calledBulk = true;
    }
    return { ok: true, json: async () => [] };
  };
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, []);
    assert.equal(calledBulk, false);
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

test('handler maps a successful detail request', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SPOONACULAR_API_KEY = 'test-key';
  let capturedUrl;
  globalThis.fetch = async (url) => {
    capturedUrl = url;
    return { ok: true, json: async () => upstreamDetail };
  };
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { id: '1' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(capturedUrl.startsWith('https://api.spoonacular.com/recipes/1/information'), true);
    assert.equal(capturedUrl.includes('apiKey=test-key'), true);
    assert.deepEqual(res.body, handler.mapDetail(upstreamDetail));
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

test('handler returns a friendly 502 on upstream rate limiting', async () => {
  const previousKey = process.env.SPOONACULAR_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SPOONACULAR_API_KEY = 'test-key';
  globalThis.fetch = async () => ({ ok: false, status: 429 });
  try {
    const res = mockRes();
    await handler({ method: 'GET', query: { ingredients: 'chicken' } }, res);
    assert.equal(res.statusCode, 502);
    assert.equal(typeof res.body.error, 'string');
    assert.equal(res.body.error.includes('undefined'), false);
  } finally {
    restoreKey(previousKey);
    globalThis.fetch = previousFetch;
  }
});

test('handler rejects non-GET methods', async () => {
  const res = mockRes();
  await handler({ method: 'POST', query: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(typeof res.body.error, 'string');
});
