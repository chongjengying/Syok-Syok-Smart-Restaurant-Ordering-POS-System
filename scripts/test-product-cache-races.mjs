import assert from 'node:assert/strict';

const storage = new Map();
globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
const { clearProductCache, getProductCache, invalidateProductCache, refreshProductCache, PRODUCT_CACHE_KEY } = await import('../src/services/product-cache.service.ts');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const product = id => ({ id, name: id, price: 1, isActive: true, isAvailable: true });

const old = deferred();
const oldRequest = refreshProductCache(() => old.promise);
clearProductCache();
const current = deferred();
const currentRequest = refreshProductCache(() => current.promise);
current.resolve([product('branch-b')]);
await currentRequest;
old.resolve([product('branch-a')]);
await oldRequest;
assert.equal(getProductCache()?.products[0].id, 'branch-b', 'A cleared request must not repopulate the cache after a branch or session change');
assert.equal(JSON.parse(storage.get(PRODUCT_CACHE_KEY)).products[0].id, 'branch-b');

const prior = deferred();
invalidateProductCache();
const priorRequest = refreshProductCache(() => prior.promise);
const forced = deferred();
const forcedRequest = refreshProductCache(() => forced.promise, true);
forced.resolve([product('updated')]);
await forcedRequest;
prior.resolve([product('stale')]);
await priorRequest;
assert.equal(getProductCache()?.products[0].id, 'updated', 'A forced refresh must not join an older pending request');

clearProductCache();
const pending = deferred();
const pendingRequest = refreshProductCache(() => pending.promise);
invalidateProductCache();
const replacement = deferred();
const replacementRequest = refreshProductCache(() => replacement.promise);
pending.resolve([product('invalidated')]);
await pendingRequest;
replacement.resolve([product('latest')]);
await replacementRequest;
assert.equal(getProductCache()?.products[0].id, 'latest');
console.log('VERIFIED PASS: product-cache branch clear, forced refresh and invalidation races');
