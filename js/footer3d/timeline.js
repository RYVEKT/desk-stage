/**
 * フッターの3Dシーン「机の上の1日」の進行表。
 * どの部品も時刻 t(秒) の純関数で動くので、任意の時点をそのまま再現できる。
 */
const STEPS = [
  { act: "print", sec: 22, from: 1080, label: "ミニ舞台を印刷" },
  { act: "move", sec: 6, from: 1190, label: "机に飾る" },
  { act: "stand", sec: 5, from: 1200, label: "アクスタを立てる" },
  { act: "wear", sec: 5, from: 1205, label: "ぬいにヘッドホン" },
  { act: "neon", sec: 5, from: 1210, label: "ネオンを灯す" },
  { act: "show", sec: 20, from: 1215, label: "机の上で開演", accent: true },
  { act: "close", sec: 5, from: 1320, label: "おやすみ" },
];
const END = 1350;

export const LOOP = STEPS.reduce((sum, s) => sum + s.sec, 0);
export const AT = {};
STEPS.reduce((sum, s) => {
  AT[s.act] = sum;
  return sum + s.sec;
}, 0);

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ramp = (t, a, b) => clamp((t - a) / (b - a));
export const mix = (a, b, p) => a + (b - a) * p;
export const ease = (p) => p * p * (3 - 2 * p);
export const easeOut = (p) => 1 - (1 - p) ** 3;
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export function momentAt(raw) {
  const t = ((raw % LOOP) + LOOP) % LOOP;
  let i = STEPS.length - 1;
  while (t < AT[STEPS[i].act]) i -= 1;
  const step = STEPS[i];
  const p = (t - AT[step.act]) / step.sec;
  const min = mix(step.from, STEPS[i + 1] ? STEPS[i + 1].from : END, p);
  const m = Math.floor(min / 5) * 5;
  return {
    t,
    p,
    act: step.act,
    label: step.label,
    accent: Boolean(step.accent),
    clock: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    print: ramp(t, AT.print + 0.8, AT.print + 20.5),
    // 部屋の明かり。開演の前に落とす
    room: 1 - ease(ramp(t, AT.neon - 0.6, AT.neon + 1.6)) * 0.86,
    neon: ramp(t, AT.neon + 0.4, AT.neon + 3.6),
    show: ease(ramp(t, AT.show - 0.4, AT.show + 1.6)) * (1 - ease(ramp(t, AT.close - 0.6, AT.close + 1.2))),
    fade: Math.max(ease(ramp(t, LOOP - 2, LOOP - 0.1)), 1 - ease(ramp(t, 0, 1.6))),
  };
}
