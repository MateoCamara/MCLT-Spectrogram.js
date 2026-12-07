# MCLT-Spectrogram.js

**Forward Modulated Complex Lapped Transform (MCLT) spectrogram in JavaScript — for the
browser and Node.**

This module slices a signal into 50%-overlapping frames, applies a half-cosine (MLT)
window, and computes the MCLT of each frame, producing a complex spectrogram. It is the
JavaScript counterpart of the Python [`mdct.fast.mclt`](https://github.com/nils-werner/mdct)
used in the sibling project
[`mclt-griffin-lim`](https://github.com/MateoCamara/mclt-griffin-lim).

## What is the MCLT?

The **Modulated Complex Lapped Transform** (Malvar, 1999) is a complex extension of the
MDCT: a critically sampled, perfectly reconstructing *lapped* transform whose complex
coefficients carry both magnitude and phase, while its overlapping windows reduce the block
artifacts of a plain DFT frame. That makes it a useful front-end for audio analysis where
phase matters.

## Installation

Browser — load [math.js](https://mathjs.org/) first, then this file:

```html
<script src="https://cdn.jsdelivr.net/npm/mathjs@15/lib/browser/math.js"></script>
<script src="mclt.js"></script>
```

Node / bundlers:

```bash
npm install mathjs
```

## Usage

### Browser

```html
<script>
  // `spectrogramMCLT` and friends are available as globals once both scripts are loaded.
  const signal = /* Array<number> of audio samples */;
  const spectrogram = spectrogramMCLT(signal, 1024, true);
</script>
```

### Node

```js
const { spectrogramMCLT } = require('./mclt');

const signal = [...Array(2048).keys()];      // your real signal here
const spectrogram = spectrogramMCLT(signal, 1024, true);
console.log(spectrogram.length, 'frames of', spectrogram[0].length, 'complex bins');
```

## API

### `spectrogramMCLT(data, framelength = 1024, centered = true)`

| Parameter     | Default | Description |
|---------------|---------|-------------|
| `data`        | —       | Real input signal (`Array<number>`). Not mutated. |
| `framelength` | `1024`  | Frame length; **must be a power of two**. Overlap is fixed to 2, so the hop size is `framelength / 2`. |
| `centered`    | `true`  | If `true`, zero-pad `framelength / 2` samples on each side so the edge frames are centered. |

**Returns** an array of frames; each frame is an array of `framelength / 2`
[math.js complex numbers](https://mathjs.org/docs/datatypes/complex_numbers.html)
(each with `.re` and `.im`). For the default `framelength = 1024`, every frame has `512`
complex bins. The number of frames is `paddedLength / hopsize - 1`.

Other exported helpers: `mclt`, `windowCosine`, `centerPad`, `zeroPad`,
`processSpectrogram`, and `example` (a ramp-signal smoke test).

## Performance

The core `mclt()` uses a **naive O(N²) DFT** (math.js complex numbers, no FFT). This is fine
for short or offline signals but slow for long, real-time audio — replacing the DFT with an
FFT is future work.

## Notes

- `framelength` must be a power of two; `spectrogramMCLT` throws otherwise.
- The `sqrt(1/N)` scaling in `mclt()` is paired with the matching inverse MCLT (which uses
  `sqrt(N)`) so that forward∘inverse round-trips. This convention may differ from Python
  `mdct.fast.mclt` by a constant factor; it is intentional.

## Test

```bash
npm install
npm test        # runs node test.js
```

## References

- H. S. Malvar, *"A modulated complex lapped transform and its applications to audio
  processing,"* ICASSP, 1999.
- The Python `mdct` package by Nils Werner: <https://github.com/nils-werner/mdct>.

## Citation

This code is part of the work published in the paper below. If you use it, please cite:

```bibtex
@article{camara2022phase,
  title={Phase-Aware Transformations in Variational Autoencoders for Audio Effects},
  author={C{\'a}mara, Mateo and Blanco, Jos{\'e} Luis},
  journal={Journal of the Audio Engineering Society},
  volume={70},
  number={9},
  pages={731--741},
  year={2022},
  publisher={Audio Engineering Society},
  doi={10.17743/jaes.2022.0042}
}
```

Audio examples: <https://mateocamara.github.io/phase-vae/>.

## License

Released under the [MIT License](LICENSE).

---

If you find this useful, please give it a ⭐. Comments and ideas are welcome — contact
details at <https://www.mateocamara.com>.
