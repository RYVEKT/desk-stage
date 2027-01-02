import { initChromeControls } from "./chrome.js?v=20261231-2";
import { initDemo } from "./demo.js?v=20270102-2";
import { initHero } from "./hero.js?v=20270102-2";
import { initFooter } from "./footer.js?v=20261231-2";
import { initScrollStory } from "./scroll.js?v=20270102-4";

initChromeControls();
initHero();
initScrollStory();
initDemo();
initFooter();

/**
 * 見えている章に合わせて、ヘッダーの現在地を示す。
 */
function initSectionNavSpy() {
  if (typeof IntersectionObserver !== "function") return;

  const navLinks = Array.from(document.querySelectorAll(".site-nav a[data-nav-target]"));
  if (!navLinks.length) return;

  const linkMap = new Map();
  const observedSections = [];

  navLinks.forEach((link) => {
    const targetId = link.dataset.navTarget;
    const section = document.getElementById(targetId);
    if (section) {
      linkMap.set(targetId, link);
      observedSections.push(section);
    }
  });

  const topSections = [document.querySelector(".section-tight-top")].filter(Boolean);

  let currentId = null;

  function setCurrent(nextId) {
    if (nextId === currentId) return;
    currentId = nextId;
    linkMap.forEach((link, id) => {
      const active = id === currentId;
      link.classList.toggle("is-current", active);
      if (active) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  const visibleRatios = new Map();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const key = entry.target.id || "__top__";
        visibleRatios.set(key, entry.isIntersecting ? entry.intersectionRatio : 0);
      });

      let bestId = null;
      let bestRatio = 0;
      observedSections.forEach((sec) => {
        const ratio = visibleRatios.get(sec.id) || 0;
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestId = sec.id;
        }
      });

      if (bestId) {
        setCurrent(bestId);
      } else if (window.scrollY < 320) {
        setCurrent(null);
      }
    },
    {
      rootMargin: "-20% 0px -50% 0px",
      threshold: [0, 0.15, 0.4, 0.7],
    }
  );

  observedSections.forEach((sec) => observer.observe(sec));
  topSections.forEach((sec) => observer.observe(sec));
}

initSectionNavSpy();
