# Easy3DPrint (Concept)

Easy3DPrint landing page (`https://ryvekt.github.io/desk-stage/`).

小さくて扱いやすい家庭用3Dプリンターと、AIで3Dデータを作れるアプリを抱き合わせで提供するビジネスアイデアの構想サイトです（仮称 **Easy3DPrint**）。非ギーク・非エンジニアでも気軽に扱える体験を通じて、3Dプリンターの大衆化を目指しています。推し活への活用は、その中の具体的なユースケースのひとつとして紹介しています。

構想段階のため、ハードウェア・アプリともに販売は行っていません。

Static HTML + CSS + native ES Modules. No build step and no JavaScript library.

## Page

Hero (live 3D sample) → 課題 → 仕組み → 使い道 → よくある質問 → お問い合わせ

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
│   ├── layout.css       # Header, footer, buttons, section rhythm
│   └── sections.css     # Page sections and their breakpoints
└── js/
    ├── main.js          # Mobile menu and current-section marker
    ├── hero.js          # Hero sample: layer-by-layer 3D model with print checks
    ├── viewer-ui.js     # Rotation and visibility loop
    ├── model3d.js       # Small WebGL viewer and mesh builder
    └── products.js      # Parametric models (stand, tray, stage, name tag)
```

## Local Preview

Because ES Modules require HTTP(S), serve the directory with a local static server:

```bash
python3 -m http.server 8080
```
