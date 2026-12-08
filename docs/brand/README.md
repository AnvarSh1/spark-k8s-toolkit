# Tuyere Brand Assets

The logo kit in this directory was provided by the project owner. Do not modify the original designs (no recoloring, redrawing, or cropping).

## Files

| File | Usage |
|------|-------|
| `tuyere-logo-light.svg` | Full logo (mark + wordmark) for light backgrounds |
| `tuyere-logo-dark.svg` | Full logo for dark backgrounds |
| `tuyere-mark.svg` | Mark only, light background |
| `tuyere-mark-dark.svg` | Mark only, dark background |
| `tuyere-mark-512.png` | Mark at 512px, for OG image and manifest |
| `favicon.svg` | SVG favicon |
| `favicon-16.png` | 16×16 favicon |
| `favicon-32.png` | 32×32 favicon |
| `favicon-48.png` | 48×48 favicon |
| `apple-touch-icon.png` | 180×180 Apple touch icon |

`favicon.ico` (in `web/public/`) was generated from the 16, 32, and 48px PNGs using ImageMagick.

## Usage

- **Site header**: `<picture>` element with light/dark source variants
- **README**: GitHub `<picture>` syntax with `prefers-color-scheme` media query
- **Manifest**: `site.webmanifest` references 48px and 512px icons
- **Social preview**: 512px mark used as OG image

## Colors (from the logo)

- Flame gradient: `#E42E1B` → `#FF6A1A` → `#FFAD20`
- Inner glow: `#FFD98A`
- Heptagon (light): `#141C2E`
- Heptagon (dark): `#1F2A45`
- Nozzle: `#C5CFDF` / `#7C8AA3`
