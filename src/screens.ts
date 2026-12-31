// Screens: the title (kites already flying behind it), a round, the results, the kite
// collection, upgrades, the list of skies, and settings.
import { afterRound } from "./kit/adplan";
import { core } from "./kit/core";
import { icon } from "./kit/icons";
import { keepAwake, rewardedReady, showRewarded } from "./kit/native";
import { askIfDue, noteGoodMoment } from "./kit/review";
import { settingsScreen } from "./kit/settings";
import { sfx, vibrate } from "./kit/sound";
import { go, h, sheet, toast, wait, type Screen } from "./kit/ui";
import { Loop } from "./kit/loop";
import { thumb, type Look } from "./kites";
import { World, type Kite, type SkyDef } from "./sky";

const S = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  star: `<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor" stroke="#7a4b12" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC531" stroke="#B8860B" stroke-width="1.6"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4" stroke="#8a5a00" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,
  up: S('<path d="M12 19V5M5 12l7-7 7 7"/>', 20),
  kite: S('<path d="M12 2l7 8-7 10-7-10z"/><path d="M12 2v18M5 10h14"/>', 20),
  sky: S('<path d="M4 18h16M6 14l3-6 3 4 3-7 3 9"/>', 20),
  fire: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="#FF7A1A" stroke="#C2410C" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  scissors: S('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>', 18),
};

const PRIVACY = "https://anuragstpl.github.io/patang/privacy/";

interface UpgradeInfo {
  what: "string" | "agility" | "spare";
  have: number;
  max: number;
  price: number | null;
}
interface KiteInfo extends Look {
  id: number;
  name: string;
  price: number;
  owned: boolean;
}
interface State {
  level: number;
  stars: number;
  starsByLevel: number[];
  coins: number;
  upgrades: UpgradeInfo[];
  kites: KiteInfo[];
  kite: number;
  cuts: number;
  daily: { done: boolean; streak: number; best: number };
  canDouble: boolean;
}

/** Today's date on the phone, YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const state = () => core<State>("state", { today: today() });

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const coinRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.coin }), h("b", { id: "coin-n" }, String(n)));
const backRow = (title: string, back: () => void, extra?: HTMLElement) =>
  h("div", { class: "row", style: { marginBottom: "14px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: back }), h("h2", { class: "grow" }, title), extra ?? null);

// ---- title --------------------------------------------------------------------------------

const DEMO: SkyDef = {
  n: 3,
  name: "",
  style: "golden",
  wind: 0.35,
  time: 999,
  date: null,
  me: { pattern: "split", c1: "#F59E0B", c2: "#DC2626", grade: 1, agility: 1, spares: 0 },
  rivals: [
    { name: "a", pattern: "eye", c1: "#0F766E", c2: "#2563EB", grade: 1, skill: 0.6, anchor: 0.8, height: 0.75, depth: 0.3 },
    { name: "b", pattern: "band", c1: "#EC4899", c2: "#FDE68A", grade: 1, skill: 0.5, anchor: -0.7, height: 0.55, depth: 0.6 },
    { name: "c", pattern: "moon", c1: "#312E81", c2: "#F8FAFC", grade: 1, skill: 0.4, anchor: 0.45, height: 0.4, depth: 0.9 },
  ],
};

export function titleScreen(): Screen {
  let world: World | null = null;
  let loop: Loop | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen title" },
        h("div", { class: "title-stage" }, h("canvas", { id: "demo" })),
        h("div", { class: "title-top" }, h("div", { id: "coins-top" }), h("div", { class: "grow" }), h("button", { class: "icon-btn glass", "aria-label": "Settings", html: icon.gear, onclick: () => go(settings()) })),
        h("div", { class: "spacer" }),
        h("div", { class: "title-card" },
          h("div", { class: "logo" }, h("span", { class: "l1" }, "Patang"), h("span", { class: "l2" }, "Kite Fight")),
          h("p", { class: "tag" }, "Cross their strings. Saw hard. Cut them loose."),
          h("div", { class: "col", id: "title-buttons" }),
        ),
      );
    },
    async mounted(root) {
      const st = await state();
      root.querySelector("#coins-top")!.append(coinRow(st.coins));
      const daily = st.daily.done
        ? h("button", { class: "btn wide festival done", id: "btn-daily", onclick: () => go(roundScreen({ date: today() })) }, h("span", { html: icon.check }), " Festival Sky done", st.daily.streak ? h("span", { class: "streak" }, h("span", { html: ic.fire }), String(st.daily.streak)) : null)
        : h("button", { class: "btn wide festival", id: "btn-daily", onclick: () => go(roundScreen({ date: today() })) }, h("span", { html: ic.kite }), " Festival Sky · ×2 coins", st.daily.streak ? h("span", { class: "streak" }, h("span", { html: ic.fire }), String(st.daily.streak)) : null);
      root.querySelector("#title-buttons")!.append(
        h("button", { class: "btn primary wide big", id: "btn-play", onclick: () => go(roundScreen({ n: st.level })) }, h("span", { html: icon.play }), ` Fly · Sky ${st.level}`),
        daily,
        h("div", { class: "row" },
          h("button", { class: "btn wide", id: "btn-kites", onclick: () => go(kitesScreen()) }, h("span", { html: ic.kite }), " Kites"),
          h("button", { class: "btn wide", id: "btn-upgrades", onclick: () => go(upgradesScreen()) }, h("span", { html: ic.up }), " Upgrades"),
          st.level > 1 ? h("button", { class: "btn wide", onclick: () => go(skiesScreen(st)) }, h("span", { html: ic.sky }), " Skies") : null,
        ),
        h("div", { class: "row stats" }, h("span", {}, h("b", {}, String(st.cuts)), " kites cut"), h("span", {}, h("b", {}, String(st.stars)), " stars"), h("span", {}, h("b", {}, `${st.kites.filter((k) => k.owned).length}/12`), " kites")),
      );
      if (!webglOk()) return;
      world = new World(root.querySelector<HTMLCanvasElement>("#demo")!, { cut() {}, lost() {}, sawing() {} });
      world.lift = 0.42;
      const mine = st.kites.find((k) => k.id === st.kite) ?? st.kites[0];
      world.load({ ...DEMO, me: { ...DEMO.me, pattern: mine.pattern, c1: mine.c1, c2: mine.c2 } });
      world.peaceful = true;
      world.autopilot = true;
      loop = new Loop((dt) => world?.step(dt, false));
      loop.start();
    },
    leave() {
      loop?.stop();
      world?.dispose();
    },
  };
}

function settings(): Screen {
  return settingsScreen({
    about: "Patang: Kite Fight. Fly your kite over the rooftops, cross a rival's string and saw until it snaps. Made by AIPATH DIGINEXT.",
    privacy: PRIVACY,
    onReset: async () => void (await core("reset")),
    back: () => go(titleScreen()),
    backIcon: icon.back,
  });
}

function skiesScreen(st: State): Screen {
  return {
    banner: true,
    render() {
      const grid = h("div", { class: "levels" });
      for (let n = st.level; n >= 1; n--) {
        const s = st.starsByLevel[n - 1] ?? 0;
        grid.append(h("button", { class: `lvl ${n === st.level ? "now" : ""}`, onclick: () => go(roundScreen({ n })) }, h("b", {}, String(n)), h("span", { class: "st" }, "★".repeat(s) + "☆".repeat(n === st.level ? 0 : 3 - s))));
      }
      return h("div", { class: "screen" }, backRow("Skies", () => go(titleScreen())), grid);
    },
    back: () => (go(titleScreen()), true),
  };
}

// ---- kites --------------------------------------------------------------------------------

export function kitesScreen(back: () => void = () => go(titleScreen())): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await state();
    const grid = h("div", { class: "kite-grid" });
    for (const k of st.kites) {
      const chosen = k.id === st.kite;
      const can = !k.owned && st.coins >= k.price;
      grid.append(
        h("button", {
          class: `kite-card ${chosen ? "chosen" : ""} ${k.owned ? "owned" : "locked"}`,
          id: `kite-${k.id}`,
          onclick: async () => {
            try {
              if (k.owned) {
                if (chosen) return;
                await core("choose", { kite: k.id, today: today() });
                sfx.tap();
              } else {
                if (!can) return toast(`${k.price - st.coins} more coins for ${k.name}`);
                await core("buy", { kite: k.id, today: today() });
                sfx.great();
                toast(`${k.name} is yours!`);
              }
              void draw();
            } catch (e) {
              sfx.bad();
              toast(String((e as Error).message || e));
            }
          },
        },
          h("img", { src: thumb(k, 112), alt: "" }),
          h("b", {}, k.name),
          chosen ? h("small", { class: "flying" }, "Flying") : k.owned ? h("small", {}, "Fly this") : h("small", { class: can ? "buy" : "" }, h("span", { html: ic.coin }), ` ${k.price}`),
        ),
      );
    }
    root.replaceChildren(
      backRow("Kites", back, coinRow(st.coins)),
      h("p", { class: "muted", style: { margin: "-6px 0 12px" } }, `${st.kites.filter((k) => k.owned).length} of 12 collected. Every kite flies the same; pick the one you like.`),
      grid,
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (back(), true),
  };
}

// ---- upgrades -----------------------------------------------------------------------------

const UP_TEXT = {
  string: { name: "Sharper string", note: "Cuts through a rival's string faster" },
  agility: { name: "Quicker kite", note: "Darts 8% faster when you pull" },
  spare: { name: "Spare kite", note: "One more kite if yours gets cut" },
};

export function upgradesScreen(back: () => void = () => go(titleScreen())): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await state();
    root.replaceChildren(
      backRow("Upgrades", back, coinRow(st.coins)),
      ...st.upgrades.map((u) =>
        h("div", { class: "up-card" },
          h("div", { class: "grow" }, h("b", {}, UP_TEXT[u.what].name), h("small", {}, UP_TEXT[u.what].note), h("div", { class: "pips" }, Array.from({ length: u.max }, (_, i) => h("i", { class: i < u.have ? "on" : "" })))),
          u.price === null
            ? h("span", { class: "maxed" }, "Max")
            : h("button", {
                class: `btn ${st.coins >= u.price ? "primary" : ""}`,
                id: `up-${u.what}`,
                onclick: async () => {
                  try {
                    await core("upgrade", { what: u.what, today: today() });
                    sfx.coin();
                    void draw();
                  } catch (e) {
                    sfx.bad();
                    toast(String((e as Error).message || e));
                  }
                },
              }, h("span", { html: ic.coin }), ` ${u.price}`),
        ),
      ),
      h("p", { class: "muted", style: { marginTop: "10px", fontSize: "14px" } }, "Coins come from every kite you cut, from stars, and double from the Festival Sky."),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (back(), true),
  };
}

// ---- a round ------------------------------------------------------------------------------

export type Which = { n: number } | { date: string };

export function roundScreen(which: Which): Screen {
  let world: World | null = null;
  let loop: Loop | null = null;
  let sky: SkyDef;
  let root: HTMLElement;
  let left = 0;
  let playing = false;
  let ended = false;
  let paused = false;
  let spares = 0;
  let secondChance = true;
  let lastTick = 99;
  let sawT = 0;
  const isDaily = "date" in which;

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, "0")}`;
  const pop = (x: number, y: number, text: string, cls = "") => {
    const el = h("div", { class: `pop ${cls}`, style: { left: `${x}px`, top: `${y - 30}px` } }, text);
    root.append(el);
    setTimeout(() => el.remove(), 1100);
  };

  const hud = () => {
    if (!world) return;
    root.querySelector("#timer")!.textContent = fmt(Math.max(0, left));
    root.querySelector("#timer")!.classList.toggle("hot", playing && left < 10);
    // the pench meter, beside the crossing
    const m = root.querySelector<HTMLElement>("#pench")!;
    const p = world.pench;
    if (p && playing) {
      const s = world.screen(p.at);
      const W = root.clientWidth;
      m.style.transform = `translate(${Math.round(Math.min(W - 74, Math.max(74, s.x)))}px, ${Math.round(Math.max(130, s.y))}px)`;
      m.classList.add("on");
      m.querySelector<HTMLElement>(".mine")!.style.width = `${Math.min(50, p.mine * 50)}%`;
      m.querySelector<HTMLElement>(".theirs")!.style.width = `${Math.min(50, p.theirs * 50)}%`;
      m.querySelector<HTMLElement>(".theirs")!.style.background = p.k.look.c1;
      m.querySelector(".who")!.textContent = p.mine >= p.theirs ? "Saw! Saw!" : `${p.k.name} is winning`;
    } else m.classList.remove("on");
  };

  const drawTally = () => {
    const t = root.querySelector("#tally")!;
    t.replaceChildren(
      ...sky.rivals.map((r) => {
        const k = world?.kites.find((x) => !x.me && x.name === r.name);
        return h("img", { class: `rival ${k && !k.alive ? "cut" : ""}`, src: thumb(r, 48), alt: r.name, title: r.name });
      }),
    );
    root.querySelector("#spares")!.replaceChildren(...Array.from({ length: spares }, () => h("img", { class: "spare", src: thumb(sky.me, 36), alt: "spare kite" })));
  };

  async function end(): Promise<void> {
    if (ended || !world) return;
    ended = true;
    playing = false;
    world.release();
    sfx.whistle();
    const args = { ...which, cuts: world.cuts, lostAny: world.lostAny, left: Math.max(0, left), today: today() };
    const r: any = await core("finish", args);
    await wait(1100);
    await afterRound();
    if (r.stars === 3) noteGoodMoment(1);
    showResult(r);
  }

  function showResult(r: any): void {
    const stars = h("div", { class: "stars" }, [0, 1, 2].map((i) => h("span", { class: `s ${i < r.stars ? "on" : ""}`, style: { animationDelay: `${0.15 + i * 0.18}s` }, html: ic.star })));
    const coinsLine = h("p", { class: "coins-line" }, h("span", { html: ic.coin }), h("b", { id: "won" }, ` +${r.coins}`), " coins");
    const dbl = r.coins > 0 && rewardedReady()
      ? h("button", {
          class: "btn reward wide",
          id: "btn-double",
          onclick: async () => {
            if (!(await showRewarded())) return toast("The video didn't finish, so no bonus this time");
            await core("double", { today: today() });
            sfx.coin();
            (root.querySelector("#won") as HTMLElement).textContent = ` +${r.coins * 2}`;
            dbl!.remove();
          },
        }, h("span", { html: icon.ad }), " Double coins")
      : null;
    const headline = r.all ? (r.stars === 3 ? "Clean sweep!" : "Every kite cut!") : r.passed ? "Kai po che!" : r.cuts > 0 ? "Close one!" : "Your kite got cut";
    const sub = isDaily && r.firstToday
      ? h("p", { class: "streak-line" }, h("span", { html: ic.fire }), ` Festival streak: ${r.streak} day${r.streak === 1 ? "" : "s"}`)
      : h("p", {}, `${r.cuts} of ${r.total} kites cut${sky.name ? ` · ${sky.name}` : ""}`);
    const next = isDaily
      ? h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(r.passed ? titleScreen() : roundScreen(which)) }, r.passed ? "Done" : "Try again")
      : r.passed
        ? h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(roundScreen({ n: r.next })) }, `Next · Sky ${r.next}`)
        : h("button", { class: "btn primary wide", id: "btn-next", onclick: () => go(roundScreen(which)) }, "Try again");
    const card = h("div", { class: "result on" },
      h("div", { class: "result-card" },
        stars,
        h("h2", {}, headline),
        sub,
        coinsLine,
        h("div", { class: "col", style: { marginTop: "12px" } },
          dbl,
          next,
          h("div", { class: "row" },
            h("button", { class: "btn wide", onclick: () => go(upgradesScreen(() => go(titleScreen()))) }, h("span", { html: ic.up }), " Upgrades"),
            h("button", { class: "btn wide", onclick: () => go(kitesScreen(() => go(titleScreen()))) }, h("span", { html: ic.kite }), " Kites"),
            h("button", { class: "btn wide ghost", onclick: () => go(titleScreen()) }, "Menu"),
          ),
        ),
      ),
    );
    root.append(card);
    sfx.coin();
    askIfDue(4);
  }

  /** The player's kite was cut: a spare goes up, or a video for another, or the round ends. */
  async function lost(x: number, y: number): Promise<void> {
    sfx.bad();
    vibrate(80);
    pop(x, y, "Cut!", "lost");
    if (!world || ended) return;
    if (world.rivalsLeft() === 0) return;
    if (spares > 0) {
      spares -= 1;
      drawTally();
      await wait(1200);
      if (ended) return;
      toast("Spare kite up!");
      world.relaunch();
      return;
    }
    if (secondChance && rewardedReady()) {
      secondChance = false;
      await wait(900);
      paused = true;
      const pick = await sheet(h("div", {}, h("h2", {}, "Your kite got cut!"), h("p", { class: "muted" }, `${world.rivalsLeft()} kite${world.rivalsLeft() === 1 ? "" : "s"} still up. Watch a short video to fly a new one?`)), [
        { label: "New kite (video)", value: "go", kind: "reward" },
        { label: "End round", value: "end" },
      ]);
      paused = false;
      if (pick === "go" && (await showRewarded())) {
        world.relaunch();
        sfx.good();
        return;
      }
    }
    await wait(600);
    void end();
  }

  const start = () => {
    playing = true;
    root.querySelector("#tipline")?.classList.remove("on");
  };
  const down = (e: PointerEvent) => {
    if (ended || paused || !world) return;
    if ((e.target as HTMLElement).closest("button")) return;
    if (!playing && left > 0 && !world.autopilot) start();
    world.pointer(e.clientX, e.clientY);
  };
  const move = (e: PointerEvent) => {
    if (!world || !playing || e.buttons === 0 && e.pointerType === "mouse") return;
    world.pointer(e.clientX, e.clientY);
  };
  const up = () => world?.release();

  return {
    banner: false,
    render() {
      root = h("div", { class: "screen play game" },
        h("canvas", { id: "stage" }),
        h("div", { class: "hud" },
          h("button", { class: "icon-btn glass", "aria-label": "Back", html: icon.back, onclick: () => go(titleScreen()) }),
          h("div", { class: "grow center" }, h("div", { class: "timer", id: "timer" }, "")),
          h("div", { class: "spares", id: "spares" }),
        ),
        h("div", { class: "tally", id: "tally" }),
        h("div", { class: "pench", id: "pench" }, h("div", { class: "pbar" }, h("i", { class: "mine" }), h("i", { class: "theirs" })), h("span", { class: "who" }, "")),
        h("div", { class: "tipline on", id: "tipline" }, "Drag to fly · cross a string and saw"),
      );
      root.addEventListener("pointerdown", down);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      return root;
    },
    async mounted() {
      keepAwake(true);
      if (!webglOk()) {
        root.append(h("div", { class: "result on" }, h("div", { class: "result-card" }, h("h2", {}, "3D isn't available"), h("p", {}, "This phone can't draw 3D right now. Try restarting the app."))));
        return;
      }
      try {
        sky = await core<SkyDef>(isDaily ? "daily" : "level", which as Record<string, unknown>);
      } catch (e) {
        toast(String((e as Error).message || e));
        return go(titleScreen());
      }
      left = sky.time;
      spares = sky.me.spares;
      world = new World(root.querySelector<HTMLCanvasElement>("#stage")!, {
        cut(_k: Kite, x: number, y: number) {
          sfx.great();
          vibrate(40);
          pop(x, y, "Kai po che!", "big");
          drawTally();
          if (world && world.rivalsLeft() === 0) void wait(1400).then(end);
        },
        lost(x, y) {
          void lost(x, y);
        },
        sawing() {},
      });
      world.load(sky);
      drawTally();
      root.querySelector("#tipline")!.textContent = isDaily ? "Festival Sky · drag to fly" : `${sky.name} · drag to fly`;
      setTimeout(() => root.querySelector("#tipline") && !playing && (root.querySelector("#tipline")!.textContent = "Drag to fly · cross a string and saw"), 2200);
      (window as any).__round = { world, end, start: () => start(), get left() { return left; } };
      hud();
      loop = new Loop((dt) => {
        if (!world) return;
        if (paused) dt = 0;
        if (playing) {
          left -= dt;
          if (left <= 5 && Math.ceil(left) !== lastTick && left > 0) {
            lastTick = Math.ceil(left);
            sfx.tick();
          }
          if (left <= 0) void end();
          // the zip of strings sawing
          if (world.sawing) {
            sawT -= dt;
            if (sawT <= 0) {
              sfx.tick();
              sawT = 0.09;
            }
          }
        }
        world.step(dt, playing && !paused);
        hud();
      });
      loop.start();
    },
    leave() {
      keepAwake(false);
      loop?.stop();
      world?.dispose();
      world = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      (window as any).__round = null;
    },
    back: () => (go(titleScreen()), true),
  };
}
