const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');

test('hidden detail image is removed from layout', () => {
  assert.match(css, /\.detail-image\[hidden\]\s*\{[^}]*display:\s*none/);
});

function stubElement() {
  return {
    addEventListener() {},
    classList: { toggle() {}, remove() {} },
    replaceChildren() {},
    appendChild() {},
    setAttribute() {},
    removeAttribute() {},
    scrollIntoView() {},
    textContent: '',
    hidden: false,
  };
}

global.document = {
  getElementById: stubElement,
  createElement: stubElement,
  addEventListener() {},
};

const { isSafeUrl, isQuickMeal } = require('../recipe.js');

test('source link rejects non-http URLs', () => {
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrl('https://example.com/recipe'), true);
  assert.equal(isSafeUrl('http://example.com'), true);
});

test('isQuickMeal is true only for positive cook times under 30', () => {
  assert.equal(isQuickMeal(25), true);
  assert.equal(isQuickMeal(29), true);
  assert.equal(isQuickMeal(30), false);
  assert.equal(isQuickMeal(31), false);
  assert.equal(isQuickMeal(0), false);
  assert.equal(isQuickMeal(undefined), false);
  assert.equal(isQuickMeal(null), false);
});

test('cards have hover and focus treatments', () => {
  assert.match(css, /\.card\s*\{[^}]*transition:[^}]*transform/);
  assert.match(css, /\.card:hover,\s*\.card:focus-visible\s*\{[^}]*transform:\s*translateY\(-4px\)[^}]*box-shadow/);
  assert.match(css, /\.badge\s*\{/);
  assert.match(css, /\.card:hover img,\s*\.card:focus-visible img\s*\{[^}]*transform:\s*scale\(1\.04\)/);
});

test('reduced motion disables card transforms', () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*transform:\s*none/);
});
