/**
 * Node smoke test for mclt.js.
 *
 * Run with:  npm test     (or: node test.js, after `npm install`)
 *
 * It exercises the full pipeline on a synthetic ramp signal and checks shape, determinism,
 * non-trivial energy, input immutability, and the framelength validation.
 */

const assert = require('assert');
const { spectrogramMCLT, example } = require('./mclt');

function isFiniteComplex(z) {
    return z && typeof z.re === 'number' && typeof z.im === 'number'
        && Number.isFinite(z.re) && Number.isFinite(z.im);
}

// 1) Shape: a 2048-sample ramp, framelength 1024, centered -> 5 frames of 512 complex bins.
const spec = example(2048);
assert.strictEqual(spec.length, 5, `expected 5 frames, got ${spec.length}`);
for (const frame of spec) {
    assert.strictEqual(frame.length, 512, `expected 512 bins per frame, got ${frame.length}`);
    assert.ok(frame.every(isFiniteComplex), 'every bin must be a finite complex number');
}
console.log(`OK  shape: ${spec.length} frames x ${spec[0].length} complex bins`);

// 2) Determinism: same input -> identical output (no randomness in the transform).
const a = spectrogramMCLT([...Array(2048).keys()]);
const b = spectrogramMCLT([...Array(2048).keys()]);
assert.deepStrictEqual(
    a.map(f => f.map(z => [z.re, z.im])),
    b.map(f => f.map(z => [z.re, z.im])),
    'output must be deterministic'
);
console.log('OK  deterministic across runs');

// 3) Non-trivial: the spectrogram should contain real energy.
const maxMag = Math.max(...spec.flat().map(z => Math.hypot(z.re, z.im)));
assert.ok(maxMag > 1e-6, 'spectrogram should contain non-zero energy');
console.log(`OK  non-trivial energy (max |X| = ${maxMag.toFixed(4)})`);

// 4) spectrogramMCLT must not mutate the caller's input array.
const input = [...Array(2048).keys()];
const lenBefore = input.length;
spectrogramMCLT(input);
assert.strictEqual(input.length, lenBefore, 'input array must not be mutated');
console.log('OK  input array is not mutated');

// 5) framelength validation rejects non-powers-of-two.
assert.throws(() => spectrogramMCLT([1, 2, 3, 4], 1000), /power of two/);
console.log('OK  rejects non-power-of-two framelength');

console.log('\nALL TESTS PASSED');
