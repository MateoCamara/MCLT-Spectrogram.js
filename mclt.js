/**
 * MCLT-Spectrogram.js
 *
 * Forward Modulated Complex Lapped Transform (MCLT) spectrogram in JavaScript.
 *
 * This is the JavaScript counterpart of the Python `mdct.fast.mclt` transform: it slices a
 * signal into 50%-overlapping frames, applies a half-cosine (MLT) window, and computes the
 * MCLT of each frame. The MCLT (Malvar, 1999) is a complex extension of the MDCT — a
 * critically sampled, perfectly reconstructing lapped transform whose complex coefficients
 * carry both magnitude and phase.
 *
 * Dependency: math.js (https://mathjs.org/) for complex arithmetic. In the browser, load
 * math.js first so the global `math` exists; in Node it is pulled in via `require('mathjs')`
 * by the bridge below.
 *
 * Reference: H. S. Malvar, "A modulated complex lapped transform and its applications to
 * audio processing," ICASSP, 1999.
 *
 * @module mclt
 */

// Dependency bridge: in Node, load math.js into the same `math` symbol the functions below
// expect. In the browser, `math` is already the global provided by the math.js <script>, so
// this is a no-op (a pre-existing global `var` is not reset by this hoisted declaration).
if (typeof math === 'undefined' && typeof require !== 'undefined') {
    // eslint-disable-next-line no-var
    var math = require('mathjs');
}

// windows section

/**
 * Build the analysis window: the half-cosine (sine) MLT window
 * `w[i] = sin(pi / M * (i + 0.5))`, which guarantees perfect reconstruction for a
 * 50%-overlap lapped transform.
 *
 * @param {number} bufferSize  Window length M (equals the frame length).
 * @returns {number[]} The window coefficients, length `bufferSize`.
 */
function windowCosine(bufferSize) {
    let windowValues = []
    for (let i = 0; i < bufferSize; i++) {
        // Half-sample-centered sine window; period set by the actual frame length.
        windowValues[i] = Math.sin(Math.PI / bufferSize * (i + 0.5));
    }
    return windowValues;
}

// utils section

/**
 * Pad `framelength / 2` zeros on both sides so the first and last frames are centered
 * (mirrors `center=True` in the Python implementation). Non-mutating: returns a new array.
 *
 * @param {number[]} data        Input signal.
 * @param {number} framelength   Frame length (must be even).
 * @returns {number[]} A new, zero-padded array.
 */
function centerPad(data, framelength) {
    let zerosArray = Array(framelength / 2).fill(0);
    return zerosArray.concat(data).concat(zerosArray)
}

/**
 * Right-pad with zeros until the length is a whole multiple of `framelength`.
 * Note: mutates and returns the array it is given (callers pass a copy).
 *
 * @param {number[]} data        Signal to pad in place.
 * @param {number} framelength   Frame length.
 * @returns {number[]} The same array, padded.
 */
function zeroPad(data, framelength) {
    while (data.length % framelength !== 0) {
        data.push(0);
    }
    return data;
}

/**
 * Window a single frame and compute its forward MCLT.
 *
 * @param {number[]} signalChunk  One frame of the (padded) signal, length `framelength`.
 * @param {number} framelength    Frame length.
 * @returns {object[]} The MCLT of the frame: `framelength / 2` math.js complex numbers.
 */
function processSpectrogram(signalChunk, framelength) {
    let data = math.dotMultiply(signalChunk, windowCosine(framelength));
    return mclt(data);
}

// Spectrogram section

/**
 * Compute the MCLT spectrogram of a signal: window 50%-overlapping frames and MCLT each one.
 *
 * @param {number[]} data              Real input signal.
 * @param {number} [framelength=1024]  Frame length; must be a power of two. Overlap is fixed
 *                                     to 2 (50%), so the hop size is `framelength / 2`.
 * @param {boolean} [centered=true]    If true, zero-pad `framelength / 2` on each side so the
 *                                     edge frames are centered.
 * @returns {object[][]} An array of frames; each frame is an array of `framelength / 2`
 *                       math.js complex numbers (magnitude + phase).
 */
function spectrogramMCLT(data, framelength = 1024, centered = true) {
    // The MCLT requires a power-of-two (hence even) frame length.
    if (!Number.isInteger(framelength) || framelength < 2 || (framelength & (framelength - 1)) !== 0) {
        throw new Error(`framelength must be a power of two, got ${framelength}`);
    }

    let overlap = 2;
    let hopsize = framelength / overlap;

    // Work on a copy so we never mutate the caller's array (zeroPad appends in place).
    let signal = Array.from(data);

    if (centered) {
        signal = centerPad(signal, framelength);
    }
    signal = zeroPad(signal, framelength);

    // With 50% overlap, the number of full frames is signal.length / hopsize - 1. The loop
    // stops one frame earlier than the naive bound so the final slice never overruns the
    // signal (which would yield a short frame and a math.js dimension-mismatch error).
    let values = [];
    for (let chunk = 0; chunk < signal.length / hopsize - 1; chunk++) {
        values.push(processSpectrogram(signal.slice(chunk * hopsize, (chunk * hopsize) + framelength), framelength));
    }

    return values;
}

// transformation section

/**
 * Forward Modulated Complex Lapped Transform of a single (already windowed) frame.
 *
 * Pipeline (equivalent to the Python `mdct.fast` kernel): apply a pre-twiddle, take a DFT,
 * apply a post-twiddle, keep the first N bins (the transform is critically sampled), and
 * scale by `sqrt(1 / N)`.
 *
 * Note 1 — performance: the DFT here is a naive O(N^2) double loop (math.js complex numbers,
 * no FFT). It is fine for short/offline use but slow for long real-time audio; replacing it
 * with an FFT is future work.
 *
 * Note 2 — scaling: the `sqrt(1 / N)` normalisation pairs with the matching inverse MCLT
 * (which uses `sqrt(N)`) so that forward∘inverse round-trips to the identity. This convention
 * may differ from Python `mdct.fast.mclt` by a constant factor (~sqrt(2)); it is kept as-is.
 *
 * Note 3 — the `odd = false` branch is experimental and untested; only the default
 * `odd = true` path is exercised. It is left unchanged from the original.
 *
 * @param {number[]} x          One windowed frame, length `2 * N`.
 * @param {boolean} [odd=true]  Use the odd (Type-IV) frequency offset (the tested path).
 * @returns {object[]} N = `x.length / 2` math.js complex MCLT coefficients.
 */
function mclt(x, odd = true) {
    let N = Math.floor(x.length / 2);
    let n0 = (N + 1) / 2;
    let pre_twiddle = [];
    let offset;
    let outlen;
    if (odd) {
        // Pre-rotation exp(-j*pi*i / (2N)) for the DCT-IV/DFT factorization.
        outlen = N;
        for (let i = 0; i < N * 2; i++) {
            pre_twiddle.push(math.exp(math.complex(0, -1 * math.pi * i / (N * 2))));
        }
        offset = 0.5;
    } else {
        // Experimental / untested branch (see Note 3 in the function docstring).
        outlen = N + 1;
        pre_twiddle = 1.0;
        offset = 0.0;
    }
    // Post-rotation exp(-j*pi*n0*(i + offset) / N); offset = 0.5 realizes the odd shift.
    let post_twiddle = [];
    for (let i = 0; i < outlen; i++) {
        post_twiddle.push(math.exp(math.complex(0, -1 * math.pi * n0 * (i + offset) / N)));
    }

    // Naive O(N^2) DFT of the pre-twiddled frame: X[k] = sum_ii aux_mul[ii] * exp(-j*2*pi*k*ii / (2N)).
    let X = []
    let aux_mul = math.dotMultiply(x, pre_twiddle);
    for (let k = 0; k < N * 2; k++) {
        let aux_mul2 = -2 * math.pi * k / (N * 2);
        X[k] = []
        for (let ii = 0; ii < N * 2; ii++) {
            X[k].push(math.dotMultiply(aux_mul[ii], math.exp(math.complex(0, aux_mul2 * ii))))
        }
        X[k] = X[k].reduce((a, b) => math.add(a, b));
    }

    if (!odd) {
        // Experimental branch only (unreachable for the default odd = true).
        X[0] *= math.sqrt(0.5);
        X[X.length - 1] *= math.sqrt(0.5);
    }

    // Keep the first N bins (critical sampling), apply the post-twiddle and the sqrt(1/N) scale.
    return math.dotMultiply(math.dotMultiply(X.slice(0, X.length / 2), post_twiddle), math.sqrt(1 / N));
}

// example

/**
 * Tiny smoke-test helper: build a ramp signal `[0, 1, ..., n-1]` and return its MCLT
 * spectrogram with the default settings.
 *
 * @param {number} [sampleDataSize=2048]  Length of the synthetic ramp signal.
 * @returns {object[][]} The MCLT spectrogram of the ramp.
 */
function example(sampleDataSize = 2048) {
    let sampleData = []
    for (let i = 0; i < sampleDataSize; i++) {
        sampleData.push(i)
    }

    return spectrogramMCLT(sampleData)
}

// Export for Node / bundlers (CommonJS). In the browser these functions are plain globals.
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        windowCosine,
        centerPad,
        zeroPad,
        processSpectrogram,
        spectrogramMCLT,
        mclt,
        example,
    };
}
