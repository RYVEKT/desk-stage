# DESK STAGE

DESK STAGE landing page (`https://ryvekt.github.io/desk-stage/`).

推し活の小物を、名前や寸法を入れて1点ずつ形にするサービスの構想サイトです。DESK STAGE は仮の名前です。構想段階で、販売はしていません。

Built as static HTML + modular CSS + native ES Modules (no build step required for GitHub Pages). The footer uses three.js r170 from jsDelivr through an import map, and loads it only when the footer comes near.

## Structure

```text
.
├── index.html               # Semantic page markup and import map
├── footer-wide.jpg          # Still of the footer scene (wide), shown before loading or without WebGL
├── footer-narrow.jpg        # Same, for narrow screens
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
    ├── footer.js            # Loads the footer scene, controls, quality fallback
    └── footer3d/            # Footer 3D scene: a day on the desk (68 s loop)
        ├── index.js         # Scene, lights, post-processing, quality levels
        ├── timeline.js      # What happens when
        ├── camera.js        # Shots, tour and drag
        ├── printer.js       # The printer, driven by the piece's cross-section
        ├── models.js        # Products from js/products.js as three.js geometry
        ├── plush.js         # Bear with shell fur
        ├── neon.js          # Bent-tube sign and its sequencer
        ├── effects.js       # Beams, confetti, dust, desk reflection
        └── kit.js           # Bevels, batching, procedural textures, layered plastic
```

デモのしきい値（印刷範囲 180 mm、文字の高さ 4 mm、すき間など）は仮の値です。`js/products.js` にまとめてあります。

## Local Preview

Because ES Modules require HTTP(S), serve the directory with a local static server:

```bash
python3 -m http.server 8080
```
