# Quantum Loom

[**Explore the interactive loom →**](https://soubhratra-panja.github.io/quantum-loom/)

Draw a closed path for a qubit. Watch a surface of linked rings form around a white thread. Then press **Phase twin** to find a second path that produces the same interference pattern.

[![A white transported state crossing a three-lobed weave of turquoise, violet and amber Hopf fibers](preview.png)](https://soubhratra-panja.github.io/quantum-loom/)

## Try it

Download this repository, extract it, and open `index.html` in a modern browser. Everything runs locally. For a single-file copy, download **quantum-loom-offline** from a successful [Actions run](https://github.com/Soubhratra-Panja/quantum-loom/actions/workflows/verify.yml) and extract the HTML file.

Leave the reference at 45° and the pass count at 1. Try this sequence.

| Action | Geometric phase | Chance of port A |
| --- | ---: | ---: |
| Start with Bloom | −117.61° | 64.9% |
| Select Phase twin | −117.61° | 64.9% |
| Restore path, then Reverse | +117.61° | 2.3% |

Set the reference to zero and try reversing again. The sign still flips, but the two probabilities now agree because cosine is even.

**Direction scan** plots both paths at all 361 integer reference angles from −180° to 180°. Drag across the chart or use the arrow keys to tune the experiment. **Maximize difference** selects the angle where the forward path has its largest advantage at port A. When the total phase is a multiple of 180°, the two traces agree for every reference setting.

Drag the weave to rotate it, or focus it and use the arrow keys. Draw directly on the disk to replace the path. **Save PNG** renders the current view at 2400 × 1800 pixels.

## What the drawing means

Each point in the editor is a complex amplitude b for the normalized state (√(1 − |b|²), b). The disk stops at |b| = 0.83 to keep the stereographic projection finite. Multiplying both components by the same phase traces a circle in the unit three-sphere. Each circle is a Hopf fiber and represents one point on the Bloch sphere.

The app samples a drawing at 240 evenly spaced positions along the closed stroke. The white thread chooses each next state so its overlap with the previous one is positive and real. The net phase after one circuit is

```text
γ = −arg ∏ⱼ ⟨ψⱼ | ψⱼ₊₁⟩     with ψₙ = ψ₀
```

Each vertex's arbitrary phase cancels in the product. The displayed phase wraps to a single turn. The detector model assumes a balanced interferometer with perfect coherence and canceled dynamical phase. After n passes with reference offset δ, the probabilities are

```text
P(A) = [1 + cos(nγ + δ)] / 2
P(B) = 1 − P(A)
```

The rings use color to show progression along the path. Brightness scans the interference fringe around each ring, with extra shading for depth and legibility. The detector readout gives the quantitative result.

### How Phase twin works

For a regular N-sided circle of amplitudes, put Δ = 2π/N and α = |γ|/N. Solving the overlap equation gives r² = sin(α) / [sin(α) + sin(Δ − α)]. The app picks the traversal direction from the sign of γ, then applies a common unitary rotation to tilt the circle. This preserves every inner product. A phase near zero uses a figure eight whose lobes cancel.

For background, see [Geometric interpretation of the Pancharatnam connection and non-cyclic polarization changes](https://www.nat.vu.nl/~tvisser/Pancharatnam.pdf) and [Measuring relational information between quantum states, and applications](https://iopscience.iop.org/article/10.1088/1367-2630/ad1a27).

## Test and build

Use Node.js 24. No dependency installation is required.

```sh
node --test loom.test.cjs
node build.cjs
```

The GitHub Actions workflow runs on pushes, pull requests, and manual dispatches. It checks the browser script, runs the geometry and raster tests, and packages `quantum-loom.html` as a downloadable artifact.
