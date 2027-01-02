import { initHero } from "./hero.js?v=20270102-29";

initHero();

import("./hero-title-3d.js?v=20270102-32")
  .then(({ initHeroTitle3D }) => initHeroTitle3D())
  .catch(() => {
    // Keep accessible HTML heading fallback if Three.js cannot load
  });
