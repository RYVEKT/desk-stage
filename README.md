# Easy3DPrint (Concept)

Easy3DPrint landing page (`https://ryvekt.github.io/desk-stage/`).

3Dプリンターの操作と運用を完全にAIを通して行えるようにし、誰もが簡単に使えるようにするビジネスアイデアの構想サイトです（仮称 **Easy3DPrint**）。推し活への活用は、具体的なユースケースのひとつとして紹介しています。

ページ内のデモは体験イメージで、実際の本体やAIには接続していません。

構想段階のため、ハードウェア・アプリともに販売は行っていません。

Static HTML + CSS + native ES Modules (Three.js via ESM CDN for interactive 3D headings). No build step.

## Page

Hero (AI operation demo) → 任せられること → 仕組み → 使い道 → お問い合わせ

## Structure

```text
.
├── index.html
├── favicon.svg
├── og-image.png         # 1200×630 share image
├── assets/*.webp        # Stills rendered from js/products.js (transparent background)
├── styles/
│   ├── tokens.css       # Colors, type, spacing
│   ├── base.css         # Reset, Japanese typography, reduced motion
│   ├── layout.css       # Footer, buttons, section rhythm
│   └── sections.css     # Page sections and their breakpoints
└── js/
    ├── main.js          # Entry point (initializes hero demo and 3D headings)
    ├── titles-3d.js     # Three.js interactive 3D headings (mouse drag / 1-finger touch swipe)
    ├── title-glyphs.js  # Noto Sans CJK JP Bold glyph outlines for all main headings
    ├── hero.js          # Hero demo: a request, the AI operating the printer, and a 3D camera view
    ├── viewer-ui.js     # Rotation and visibility loop
    ├── model3d.js       # Small WebGL viewer and mesh builder
    └── products.js      # Parametric models (stand, tray, stage, name tag)
```

## Local Preview

Because ES Modules require HTTP(S), serve the directory with a local static server:

```bash
python3 -m http.server 8080
```
