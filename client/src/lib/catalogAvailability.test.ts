import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogAvailability } from './catalogAvailability';
import { edamameVariants } from '../../../shared/edamame';

const catalog = edamameVariants.map(({ id, price }) => ({ id, price }));
const small = catalog[0];

test('initial 150 g lookup stays in checking state, then enables purchases at server price', () => {
  assert.deepEqual(getCatalogAvailability(undefined, small.id, 'pending', true), { kind: 'checking' });
  assert.deepEqual(getCatalogAvailability(catalog, small.id, 'success', false), { kind: 'available', product: small });
});

test('failed lookup does not show an unavailable size and a retry shows checking', () => {
  assert.deepEqual(getCatalogAvailability(undefined, small.id, 'error', false), { kind: 'error' });
  assert.deepEqual(getCatalogAvailability(undefined, small.id, 'error', true), { kind: 'checking' });
});

test('only a completed catalog lookup without a valid offer returns unavailable', () => {
  assert.deepEqual(getCatalogAvailability([], small.id, 'success', false), { kind: 'unavailable' });
  assert.deepEqual(getCatalogAvailability([{ id: small.id, price: '0' }], small.id, 'success', false), { kind: 'unavailable' });
  assert.deepEqual(getCatalogAvailability([], small.id, 'success', true), { kind: 'checking' });
});

test('the selected variant uses its own catalog record for all four sizes', () => {
  for (const item of catalog) {
    assert.deepEqual(getCatalogAvailability(catalog, item.id, 'success', false), { kind: 'available', product: item });
  }
});

test('explicitly out-of-stock variant cannot be ordered even with a valid price', () => {
  assert.deepEqual(getCatalogAvailability([{ ...small, availability: 'out_of_stock' as const }], small.id, 'success', false), { kind: 'unavailable' });
});
