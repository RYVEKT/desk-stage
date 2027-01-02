import { initHero } from "./hero.js?v=20270102-29";

initHero();

import("./titles-3d.js?v=20270102-35")
  .then(({ init3DTitles }) => init3DTitles())
  .catch(() => {
    // Keep accessible HTML headings if Three.js cannot load
  });
