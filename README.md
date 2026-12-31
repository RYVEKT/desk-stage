# DESK STAGE

DESK STAGE landing page (`https://ryvekt.github.io/desk-stage/`).

推し活の小物を、名前や寸法を入れて1点ずつ形にするサービスの構想サイトです。DESK STAGE は仮の名前です。構想段階で、販売はしていません。

Built as static HTML + modular CSS + native ES Modules (no build step required for GitHub Pages).

## Structure

```text
.
├── index.html               # Semantic page markup
├── styles/
│   ├── tokens.css           # Design tokens (colors, typography, radii)
│   ├── base.css             # Reset, Japanese typography rules, utilities
│   ├── layout.css           # Header, section rhythm, footer
│   ├── components.css       # Shared UI (CTA, segmented control, notice)
│   ├── sections.css         # Section-specific styles (Hero, Overview, Demo, Architecture)
│   └── responsive.css       # Breakpoints & prefers-reduced-motion
└── js/
    ├── main.js              # Entry point
    ├── model3d.js           # Small WebGL viewer and mesh builder (no library)
    ├── products.js          # Three parametric products, checks and thresholds (mm)
    ├── demo.js              # Interactive demo controller
    ├── hero.js              # Hero specimen: prints a mini stage layer by layer
    ├── viewer-ui.js         # Rotation (pointer / arrow keys) and visibility loop
    ├── chrome.js            # Mobile menu
    └── desk-scene.js        # Footer pixel animation: a day on the desk
```

デモのしきい値（印刷範囲 180 mm、文字の高さ 4 mm、すき間など）は仮の値です。`js/products.js` にまとめてあります。

## Local Preview

Because ES Modules require HTTP(S), serve the directory with a local static server:

```bash
python3 -m http.server 8080
```
