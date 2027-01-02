# Easy3DPrint (Concept)

Easy3DPrint landing page (`https://ryvekt.github.io/desk-stage/`).

小さくて扱いやすい家庭用3Dプリンターと、言葉から3DデータをつくるAIアプリを抱き合わせで提供するビジネスアイデアの構想サイトです（仮称 **Easy3DPrint**）。非ギーク・非エンジニアでも紙のプリンターのように扱える体験を通じて、3Dプリンターの大衆化を目指しています。推し活への活用は、その中の具体的なユースケースのひとつとして紹介しています。

構想段階のため、ハードウェア・アプリともに販売は行っていません。

Built as static HTML + modular CSS + native ES Modules (no build step required for GitHub Pages). The footer uses three.js r170 from jsDelivr through an import map, and loads it only when the footer comes near.

## Structure

```text
.
├── index.html               # Semantic page markup and import map
├── favicon.svg              # Easy3DPrint layered-cube mark
├── footer-wide.jpg          # Still of the footer scene (wide), shown before loading or without WebGL
├── footer-narrow.jpg        # Same, for narrow screens
├── styles/
│   ├── tokens.css           # Warm Home Product × Minimal Hardware Launch design tokens
│   ├── base.css             # Reset, Japanese typography rules, utilities
│   ├── layout.css           # Header, light/alt/dark section rhythm, footer
│   ├── components.css       # Shared UI (pill CTA, segmented control, verdict banner)
│   ├── sections.css         # Section styles (Hero, Why, Product, AI Demo, Use Cases, Architecture)
│   └── responsive.css       # Breakpoints & prefers-reduced-motion
└── js/
    ├── main.js              # Entry point & section nav spy
    ├── model3d.js           # Small WebGL viewer and mesh builder (no library)
    ├── products.js          # Parametric models (desk stand, key tray, mini stage), AI prompt presets, print checks (180 mm)
    ├── demo.js              # AI-prompt-first interactive demo controller
    ├── hero.js              # Hero specimen: cycles through AI-prompted 3D models printing layer by layer
    ├── viewer-ui.js         # Rotation (pointer / arrow keys) and visibility loop
    ├── chrome.js            # Mobile menu
    ├── footer.js            # Loads the footer scene, controls, quality fallback
    └── footer3d/            # Footer 3D scene: one example use case (hobby desk, 68 s loop)
```

デモのしきい値（印刷範囲 180 mm、文字の高さ 4 mm、すき間など）は構想を伝えるための仮の値です。`js/products.js` にまとめてあります。

## Local Preview

Because ES Modules require HTTP(S), serve the directory with a local static server:

```bash
python3 -m http.server 8080
```
