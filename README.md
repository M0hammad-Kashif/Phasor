# EpiSpec Studio

An interactive Fourier epicycle playground. Pick a bundled curve, draw directly on the canvas, then explore how complex Fourier coefficients reconstruct its path.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## What's here

- Four bundled parametric presets that render immediately without an API.
- Arc-length resampling and a normalized complex DFT in `src/math/fourier.ts`.
- A high-DPI canvas animation loop for rotating vectors and the reconstructed trail.
- Freehand pointer drawing, magnitude/frequency/alternating vector order, harmonic count, low-pass cutoff, circle and source overlays.
- Interactive magnitude bars with click-to-mute, drag-to-sculpt gain, and live energy readout.
- Low-pass, high-pass, band-pass, and notch filters with ideal, Gaussian, or Butterworth responses; phase scrambling and reset.
- Phase and time shifts, 4/8/16-bit coefficient quantization, repeatable input noise, and Hann/Hamming/Blackman window options.
- Magnitude and phase charts, linear and dB magnitude scales, and one-click spectral demos.
- Dark responsive studio layout, built with React, TypeScript, Vite, Tailwind CSS v4, Zustand, and Lucide.

## Current scope

This is the first frontend MVP. Upload/extract flows, audio, backend persistence, sharing, and export formats are future slices. Fourier analysis is client-side, so the bundled presets start instantly and work without a server.
