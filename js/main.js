import { initHero } from "./hero.js?v=20270102-24";

/** モバイルメニューの開閉。リンク選択と Escape で閉じる。 */
function initMenu() {
  const button = document.getElementById("menu-btn");
  const menu = document.getElementById("mobile-menu");
  if (!button || !menu) return;
  const setOpen = (open) => {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "閉じる" : "メニュー";
  };
  button.addEventListener("click", () => setOpen(menu.hidden));
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || menu.hidden) return;
    setOpen(false);
    button.focus();
  });
}

/** 画面の上寄りにある章を、ヘッダーの現在地として示す。 */
function initNavSpy() {
  if (typeof IntersectionObserver !== "function") return;
  const links = Array.from(document.querySelectorAll(".site-nav a"));
  const inView = new Set();
  const sections = links.map((a) => document.querySelector(a.hash));
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
      links.forEach((link, i) => {
        if (inView.has(sections[i])) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    },
    { rootMargin: "-40% 0px -59% 0px" }
  );
  sections.forEach((s) => s && observer.observe(s));
}

initMenu();
initNavSpy();
initHero();
