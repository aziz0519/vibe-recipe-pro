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

const { isSafeUrl } = require('../recipe.js');

test('source link rejects non-http URLs', () => {
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrl('https://example.com/recipe'), true);
  assert.equal(isSafeUrl('http://example.com'), true);
});
