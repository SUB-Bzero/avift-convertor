# AVIF Converter

A client-side web app for converting images to and from **AVIF** directly in the browser. Nothing is uploaded — all decoding, encoding, and ZIP bundling run locally using Web Workers and WebAssembly.

## Features

- **Batch conversion** via file picker, drag-and-drop, or clipboard paste.
- **Output formats:**
  - **Auto** (default): converts non-AVIF images to AVIF, and AVIF images to PNG (if transparent) or JPG.
  - **AVIF**, **JPG**, **PNG**, **WebP**.
- **AVIF controls:** quality slider, lossless mode, chroma subsampling, and speed preset (Fast / Balanced / Maximum).
- **JPG / WebP controls:** quality slider and custom background color for flattening transparent images into JPG.
- **Re-apply settings:** changing settings highlights affected items so you can re-convert without re-adding files.
- **Before / after compare:** inspect original and converted images side by side.
- **Downloads:** per-file download or **Download all (.zip)** with automatic unique filenames (`photo (2).jpg`, etc.).
- **Persistent preferences:** settings are saved in `localStorage`.

## Tech Stack

- **React 19** + **TypeScript** + **Vite 8**
- **WebAssembly codecs** via `@jsquash/avif`, `@jsquash/png`, and `@jsquash/webp`
- **ZIP creation** via `fflate`
- **Testing:** `vitest` and **Linting:** `oxlint`

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build for production into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run unit tests (`vitest run`) |
| `npm run lint` | Lint with `oxlint` |

## Limitations

- Animated images (GIF, animated WebP/PNG/AVIF) are converted using the **first frame only**; a note is shown on the file row.
- Metadata (EXIF/ICC/XMP) is not preserved in output files; EXIF orientation is applied during decode.
- HEIC/TIFF support depends on the browser's built-in decoder.
- Multi-threaded AVIF encoding requires cross-origin isolation (`COOP`/`COEP` headers); otherwise the single-threaded WebAssembly encoder is used automatically.
