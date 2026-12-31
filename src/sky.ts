// The sky over the rooftops: the player's kite (follows the finger), the rival flyers' kites
// (wander, then come to fight), their strings, and the pench: when two strings cross, whoever
// saws harder with the sharper string cuts the other. Also the scenery: sky by time of day,
// clouds, rooftops with water tanks and washing lines, far festival kites, lanterns at night.
import * as THREE from "three";
import { disposeKite, kiteMesh, kiteTexture, type Look } from "./kites";

export interface RivalDef extends Look {
  name: string;
  grade: number;
  skill: number;
  anchor: number;
  height: number;
  depth: number;
}
export interface SkyDef {
  n: number;
  name: string;
  style: "morning" | "noon" | "golden" | "dusk" | "night";
  wind: number;
  time: number;
  rivals: RivalDef[];
  me: Look & { grade: number; agility: number; spares: number };
  date: string | null;
}

export interface Events {
  cut(k: Kite, x: number, y: number): void;
  lost(x: number, y: number): void;
  sawing(on: boolean): void;
}

type Mode = "launch" | "wander" | "attack" | "evade";
export interface Kite {
  look: Look;
  me: boolean;
  name: string;
  grade: number;
  skill: number;
  hand: THREE.Vector3;
  z: number;
  pos: THREE.Vector2;
  vel: THREE.Vector2;
  target: THREE.Vector2;
  home: THREE.Vector2;
  speed: number;
  maxSpeed: number;
  alive: boolean;
  gone: number; // seconds since cut (when not alive)
  spin: number;
  mesh: THREE.Group;
  str: Ribbon;
  loose?: Ribbon; // the bit of string still tied to a cut kite
  mode: Mode;
  until: number;
  phase: number;
  bank: number;
  fig?: THREE.Group;
}

const STYLE = {
  morning: { top: "#6CB8EC", mid: "#CDEBFA", low: "#FBE7CF", sun: "#FFF4D6", sunAt: [-0.55, 0.32], fog: "#D7E9F0", hemi: ["#FFFFFF", "#C7B79F"], dir: "#FFF1D9", walls: ["#F2C6A0", "#9FC7E8", "#F4E1A6", "#E8A9B8", "#B9DDB0", "#F7F1E3", "#C9B8E8"], night: false },
  noon: { top: "#2F95E8", mid: "#9BD3FA", low: "#E6F3FB", sun: "#FFFFFF", sunAt: [0.35, 0.7], fog: "#CBE3F2", hemi: ["#FFFFFF", "#BCAE97"], dir: "#FFFFFF", walls: ["#F6D2B0", "#A8D2F0", "#F7E6B0", "#F0B6C4", "#C4E4BA", "#FAF6EC", "#D3C4EE"], night: false },
  golden: { top: "#5E95CC", mid: "#FFD49A", low: "#FFAE73", sun: "#FFE1A6", sunAt: [0.6, 0.12], fog: "#F5C99A", hemi: ["#FFE4C0", "#A8846A"], dir: "#FFC98A", walls: ["#E9AE82", "#8FB4D8", "#EBC983", "#D9939F", "#A8C897", "#EFD9BE", "#B7A3D6"], night: false },
  dusk: { top: "#2E3270", mid: "#E07298", low: "#FFAB66", sun: "#FFC48A", sunAt: [-0.45, 0.04], fog: "#B9718C", hemi: ["#F6B6C6", "#5A4566"], dir: "#FF9E7A", walls: ["#B98375", "#6F82AE", "#BF9F73", "#A9708A", "#7E9A7E", "#C2A99B", "#8E7BAE"], night: false },
  night: { top: "#070B24", mid: "#18205A", low: "#3A2C62", sun: "#F4F1FF", sunAt: [0.4, 0.5], fog: "#202758", hemi: ["#5A64B0", "#1A1530"], dir: "#8C96E8", walls: ["#4A4F7A", "#3E5A80", "#5C5A70", "#5A4868", "#46605A", "#5E5872", "#4E4878"], night: true },
} as const;

/** A string drawn as a thin camera-facing ribbon through a list of points. */
class Ribbon {
  mesh: THREE.Mesh;
  pts: THREE.Vector3[];
  private geo: THREE.BufferGeometry;
  private posAttr: THREE.BufferAttribute;
  constructor(n: number, color: string, public width: number, opacity = 1) {
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("position", this.posAttr);
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  update(cam: THREE.Vector3): void {
    const a = this.posAttr.array as Float32Array;
    const d = new THREE.Vector3();
    const v = new THREE.Vector3();
    const o = new THREE.Vector3();
    const n = this.pts.length;
    for (let i = 0; i < n; i++) {
      const p = this.pts[i];
      d.subVectors(this.pts[Math.min(n - 1, i + 1)], this.pts[Math.max(0, i - 1)]);
      v.subVectors(cam, p);
      o.crossVectors(d, v).normalize().multiplyScalar(this.width / 2);
      a.set([p.x + o.x, p.y + o.y, p.z + o.z, p.x - o.x, p.y - o.y, p.z - o.z], i * 6);
    }
    this.posAttr.needsUpdate = true;
  }
  set opacity(v: number) {
    const m = this.mesh.material as THREE.MeshBasicMaterial;
    m.transparent = true;
    m.opacity = v;
  }
  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Soft round sprite texture (sparks, glow, lanterns). */
function glowTex(inner: string, outer: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, outer);
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTex(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const x = c.getContext("2d")!;
  const puffs = [[70, 78, 44], [118, 62, 54], [170, 74, 46], [208, 86, 32], [44, 92, 28], [140, 92, 40]];
  for (const [px, py, r] of puffs) {
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.6, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a tiny deterministic random for the scenery
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const SEG = 18;
const PLAYER_Z = -30;
const HAND = new THREE.Vector3(1.2, 12.4, 9.5);

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.5, 900);
  kites: Kite[] = [];
  me: Kite | null = null;
  def!: SkyDef;
  wind = 0;
  time = 0;
  autopilot = false;
  /** Title demo: kites fly and cross but nobody gets cut. */
  peaceful = false;
  cuts = 0;
  lostAny = false;
  /** The pench being shown: which rival, how far each side has got, where. */
  pench: { k: Kite; mine: number; theirs: number; at: THREE.Vector3 } | null = null;
  bounds = { x0: -8, x1: 8, y0: 14, y1: 36 };
  /** Keep kites in the upper part of the sky (0 = whole flying area), e.g. above a title card. */
  private liftFrac = 0;
  private progress = new Map<Kite, { mine: number; theirs: number; at: THREE.Vector3; on: boolean }>();
  private finger: THREE.Vector2 | null = null;
  private scenery = new THREE.Group();
  private sky!: THREE.Mesh;
  private clouds: THREE.Sprite[] = [];
  private farKites: Array<{ m: THREE.Object3D; base: THREE.Vector3; ph: number }> = [];
  private lanterns: Array<{ s: THREE.Sprite; v: number; ph: number }> = [];
  private sparks: THREE.Points;
  private sparkData: Array<{ p: THREE.Vector3; v: THREE.Vector3; life: number; c: THREE.Color }> = [];
  private ro: ResizeObserver;
  private sawingNow = false;
  private disposables: Array<{ dispose(): void }> = [];

  constructor(private canvas: HTMLCanvasElement, private ev: Events) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 13.6, 14);
    this.camera.lookAt(0, 23.5, -30);
    this.scene.add(this.scenery);
    // sparks pool
    const n = 160;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, map: glowTex("rgba(255,255,255,1)", "rgba(255,255,255,0.6)"), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
    for (let i = 0; i < n; i++) this.sparkData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, c: new THREE.Color() });
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(canvas);
    this.fit();
  }

  private fit(): void {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the sky's width on narrow phones: widen the view a little when tall
    this.camera.fov = w / h < 0.5 ? 54 : 50;
    this.camera.updateProjectionMatrix();
    // flying area on the player's plane, from the screen's corners
    const a = this.onPlane(-0.86, -0.18, PLAYER_Z);
    const b = this.onPlane(0.86, 0.74, PLAYER_Z);
    this.bounds = { x0: a.x, x1: b.x, y0: a.y + (b.y - a.y) * this.liftFrac, y1: b.y };
    for (const k of this.kites) if (!k.me) k.home.copy(this.homeOf(k));
  }

  set lift(f: number) {
    this.liftFrac = f;
    this.fit();
  }

  /** Point on the plane z = `z` under normalized screen coords. */
  onPlane(nx: number, ny: number, z: number): THREE.Vector3 {
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const t = (z - this.camera.position.z) / dir.z;
    return this.camera.position.clone().add(dir.multiplyScalar(t));
  }

  /** Screen position (CSS px) of a world point. */
  screen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }

  // ---- loading -----------------------------------------------------------------------------

  load(def: SkyDef): void {
    this.def = def;
    this.wind = def.wind;
    this.time = 0;
    this.cuts = 0;
    this.lostAny = false;
    this.progress.clear();
    this.pench = null;
    for (const k of this.kites) this.removeKite(k);
    this.kites = [];
    this.buildScenery(def);
    this.me = this.addKite(def.me, true, "You", def.me.grade, 0.6, HAND.clone(), PLAYER_Z, def.me.agility);
    def.rivals.forEach((r) => {
      const z = -25 - r.depth * 20;
      const hand = new THREE.Vector3(r.anchor * 17, 9.3 + r.depth * 1.5, -12 - r.depth * 12);
      const k = this.addKite(r, false, r.name, r.grade, r.skill, hand, z, 1);
      k.fig = this.flyer(hand, r.c1);
      k.until = 1.5 + Math.random() * 2;
    });
  }

  private addKite(look: Look, me: boolean, name: string, grade: number, skill: number, hand: THREE.Vector3, z: number, agility: number): Kite {
    const mesh = kiteMesh(look, me ? 1.85 : 1.7);
    const strColor = new THREE.Color(look.c1).lerp(new THREE.Color("#ffffff"), me ? 0.35 : 0.25).getStyle();
    const str = new Ribbon(SEG, strColor, me ? 0.07 : 0.06);
    const k: Kite = {
      look, me, name, grade, skill, hand, z,
      pos: new THREE.Vector2(hand.x, hand.y + 1),
      vel: new THREE.Vector2(),
      target: new THREE.Vector2(),
      home: new THREE.Vector2(),
      speed: 0,
      maxSpeed: me ? 15 * agility : 8 + 7 * skill,
      alive: true, gone: 0, spin: 0,
      mesh, str, mode: "launch", until: 0, phase: Math.random() * 6, bank: 0,
    };
    k.home.copy(this.homeOf(k));
    if (me) k.home.set((this.bounds.x0 + this.bounds.x1) / 2 + 1.5, this.bounds.y0 + (this.bounds.y1 - this.bounds.y0) * 0.45);
    k.target.copy(k.home);
    this.scene.add(mesh, str.mesh);
    this.kites.push(k);
    return k;
  }

  private homeOf(k: Kite): THREE.Vector2 {
    const r = this.def.rivals.find((d) => d.name === k.name);
    if (!r) return k.home;
    const b = this.bounds;
    const sx = (k.z / PLAYER_Z);
    const x = (r.anchor * 0.55 * (b.x1 - b.x0)) / 2 * sx;
    const y = b.y0 + 2 + (b.y1 - b.y0 - 4) * r.height;
    return new THREE.Vector2(x, y * (0.9 + 0.1 * sx));
  }

  private removeKite(k: Kite): void {
    this.scene.remove(k.mesh, k.str.mesh);
    disposeKite(k.mesh);
    k.str.dispose();
    if (k.loose) {
      this.scene.remove(k.loose.mesh);
      k.loose.dispose();
    }
    if (k.fig) this.scenery.remove(k.fig);
  }

  /** A little person on a rooftop holding a reel. */
  private flyer(hand: THREE.Vector3, shirt: string): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.3, 10), new THREE.MeshLambertMaterial({ color: shirt }));
    body.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshLambertMaterial({ color: "#8A5A3C" }));
    head.position.y = 1.55;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#1E1410" }));
    hair.position.y = 1.6;
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), new THREE.MeshLambertMaterial({ color: "#C8432B" }));
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0.35, 0.9, 0.3);
    g.add(body, head, hair, reel);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.disposables.push(m.geometry, m.material as THREE.Material);
    });
    g.position.set(hand.x - 0.35, hand.y - 1.0, hand.z - 0.2);
    this.scenery.add(g);
    return g;
  }

  // ---- scenery -----------------------------------------------------------------------------

  private buildScenery(def: SkyDef): void {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scenery.clear();
    this.clouds = [];
    this.farKites = [];
    this.lanterns = [];
    const st = STYLE[def.style];
    const R = rnd(def.n * 97 + (def.date ? def.date.length * 131 : 7) + 3);
    this.scene.fog = new THREE.Fog(st.fog, 60, 230);
    // sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(st.top) }, mid: { value: new THREE.Color(st.mid) }, low: { value: new THREE.Color(st.low) } },
      vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vW; void main(){ float h = normalize(vW - cameraPosition).y; vec3 c = h > 0.06 ? mix(mid, top, pow(clamp((h-0.06)*1.6,0.0,1.0),0.75)) : mix(low, mid, clamp((h+0.12)/0.18,0.0,1.0)); gl_FragColor = vec4(c,1.0); }",
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyMat);
    this.disposables.push(this.sky.geometry, skyMat);
    this.scenery.add(this.sky);
    // sun or moon
    const sunTex = glowTex(st.night ? "rgba(255,255,255,1)" : "rgba(255,255,250,1)", st.night ? "rgba(220,225,255,0.5)" : "rgba(255,240,200,0.55)");
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: st.sun, fog: false, depthWrite: false, transparent: true }));
    const dir = new THREE.Vector3(st.sunAt[0], st.sunAt[1], -1).normalize();
    sun.position.copy(dir.multiplyScalar(500));
    sun.scale.setScalar(st.night ? 50 : 110);
    this.scenery.add(sun);
    this.disposables.push(sunTex, sun.material);
    // lights
    this.scenery.add(new THREE.HemisphereLight(st.hemi[0], st.hemi[1], st.night ? 1.2 : 1.6));
    const dl = new THREE.DirectionalLight(st.dir, st.night ? 0.5 : 1.5);
    dl.position.set(st.sunAt[0] * 50, 40 + st.sunAt[1] * 40, 10);
    this.scenery.add(dl);
    // stars at night
    if (st.night) {
      const pts: number[] = [];
      for (let i = 0; i < 400; i++) {
        const a = R() * Math.PI * 2;
        const e = 0.08 + R() * 1.3;
        pts.push(Math.cos(a) * Math.cos(e) * 550, Math.sin(e) * 550, Math.sin(a) * Math.cos(e) * 550);
      }
      const sg = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const sm = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 });
      this.scenery.add(new THREE.Points(sg, sm));
      this.disposables.push(sg, sm);
    }
    // clouds
    const ct = cloudTex();
    this.disposables.push(ct);
    for (let i = 0; i < (st.night ? 4 : 9); i++) {
      const m = new THREE.SpriteMaterial({ map: ct, color: st.night ? "#7A80B8" : def.style === "dusk" ? "#FFD2DC" : def.style === "golden" ? "#FFE8CC" : "#FFFFFF", transparent: true, opacity: st.night ? 0.35 : 0.85, depthWrite: false, fog: false });
      const s = new THREE.Sprite(m);
      s.position.set(-140 + R() * 280, 40 + R() * 70, -170 - R() * 120);
      s.scale.set(60 + R() * 50, 26 + R() * 18, 1);
      this.scenery.add(s);
      this.clouds.push(s);
      this.disposables.push(m);
    }
    // rooftops: rows of houses below the camera, in pastel colours, with parapets, water
    // tanks, windows and the odd washing line
    const box = new THREE.BoxGeometry(1, 1, 1);
    const tank = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
    this.disposables.push(box, tank);
    const houses: Array<{ x: number; z: number; w: number; d: number; h: number; c: string }> = [];
    for (let row = 0; row < 11; row++) {
      const z = 6 - row * 9 - R() * 2;
      let x = -46 + R() * 4;
      while (x < 46) {
        const w = 5 + R() * 6;
        const near = row < 2;
        // keep the middle near the camera low so the view down is open
        const tall = row >= 3 && R() < 0.12 ? 4 : 0;
        const h = (near && Math.abs(x + w / 2) < 7 ? 5.5 : 6 + R() * (row < 3 ? 2.5 : 4.5)) + row * 0.35 + tall;
        houses.push({ x: x + w / 2, z, w, d: 7 + R() * 2, h, c: st.walls[Math.floor(R() * st.walls.length)] });
        x += w + (R() < 0.3 ? 0.6 : 0);
      }
    }
    const wallMat = new THREE.MeshLambertMaterial({ vertexColors: false });
    const walls = new THREE.InstancedMesh(box, wallMat, houses.length);
    const parapets = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: st.night ? "#3A3550" : "#F7EFE2" }), houses.length * 4);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    let pi = 0;
    houses.forEach((hs, i) => {
      m4.compose(new THREE.Vector3(hs.x, hs.h / 2 - 2, hs.z), q, new THREE.Vector3(hs.w, hs.h + 4, hs.d));
      walls.setMatrixAt(i, m4);
      walls.setColorAt(i, col.set(hs.c));
      const top = hs.h - 2;
      const pts = [
        [hs.x, top + 2 + 0.35, hs.z + hs.d / 2 - 0.12, hs.w, 0.7, 0.24],
        [hs.x, top + 2 + 0.35, hs.z - hs.d / 2 + 0.12, hs.w, 0.7, 0.24],
        [hs.x - hs.w / 2 + 0.12, top + 2 + 0.35, hs.z, 0.24, 0.7, hs.d],
        [hs.x + hs.w / 2 - 0.12, top + 2 + 0.35, hs.z, 0.24, 0.7, hs.d],
      ];
      for (const p of pts) {
        m4.compose(new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(p[3], p[4], p[5]));
        parapets.setMatrixAt(pi++, m4);
      }
    });
    this.scenery.add(walls, parapets);
    this.disposables.push(wallMat, parapets.material as THREE.Material, walls, parapets);
    // water tanks (black, as on half the roofs in India)
    const tanks = houses.filter(() => R() < 0.45);
    const tankMesh = new THREE.InstancedMesh(tank, new THREE.MeshLambertMaterial({ color: st.night ? "#141320" : "#26262C" }), tanks.length);
    tanks.forEach((hs, i) => {
      m4.compose(new THREE.Vector3(hs.x + (R() - 0.5) * hs.w * 0.5, hs.h + 0.9, hs.z - (R() - 0.2) * hs.d * 0.3), q, new THREE.Vector3(1.4, 1.6, 1.4));
      tankMesh.setMatrixAt(i, m4);
    });
    this.scenery.add(tankMesh);
    this.disposables.push(tankMesh.material as THREE.Material, tankMesh);
    // windows on the faces toward the camera
    const winGeo = new THREE.PlaneGeometry(1, 1);
    const winMat = new THREE.MeshBasicMaterial({ color: st.night ? "#FFD27A" : "#3E4E66", fog: true });
    const wins: THREE.Matrix4[] = [];
    houses.forEach((hs) => {
      const floors = Math.max(1, Math.floor((hs.h - 1) / 3));
      const cols = Math.max(1, Math.floor(hs.w / 2.6));
      for (let f = 0; f < floors; f++)
        for (let c = 0; c < cols; c++) {
          if (R() < (st.night ? 0.45 : 0.25)) continue;
          const x = hs.x - hs.w / 2 + (c + 0.5) * (hs.w / cols);
          wins.push(new THREE.Matrix4().compose(new THREE.Vector3(x, hs.h - 3.2 - f * 3, hs.z + hs.d / 2 + 0.02), q, new THREE.Vector3(0.9, 1.3, 1)));
        }
    });
    const winMesh = new THREE.InstancedMesh(winGeo, winMat, wins.length);
    wins.forEach((m, i) => winMesh.setMatrixAt(i, m));
    this.scenery.add(winMesh);
    this.disposables.push(winGeo, winMat, winMesh);
    // washing lines with bright cloth
    const cloth = ["#E11D48", "#F59E0B", "#10B981", "#3B82F6", "#A855F7", "#F97316", "#FDE047"];
    const lineMat = new THREE.LineBasicMaterial({ color: "#4A3B32" });
    const clothGeo = new THREE.PlaneGeometry(1, 1);
    this.disposables.push(lineMat, clothGeo);
    for (const hs of houses.filter((x, i) => i % 5 === 2 && x.z > -50)) {
      const y = hs.h + 1.3;
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(hs.x - hs.w * 0.4, y, hs.z), new THREE.Vector3(hs.x + hs.w * 0.4, y, hs.z)]);
      this.scenery.add(new THREE.Line(g, lineMat));
      this.disposables.push(g);
      for (let c = 0; c < 3; c++) {
        const mm = new THREE.MeshLambertMaterial({ color: cloth[Math.floor(R() * cloth.length)], side: THREE.DoubleSide });
        const m = new THREE.Mesh(clothGeo, mm);
        m.scale.set(0.8 + R() * 0.8, 0.9 + R() * 0.7, 1);
        m.position.set(hs.x - hs.w * 0.3 + c * hs.w * 0.3, y - m.scale.y / 2, hs.z);
        this.scenery.add(m);
        this.disposables.push(mm);
      }
    }
    // the far city: a skyline of blocks, domes and towers in the haze
    const far = new THREE.MeshLambertMaterial({ color: new THREE.Color(st.fog).lerp(new THREE.Color(st.night ? "#0B0F2A" : "#7C8AA0"), 0.35) });
    const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    this.disposables.push(far, dome);
    for (let i = 0; i < 46; i++) {
      const x = -230 + i * 10 + R() * 6;
      const h = 8 + R() * 22;
      const m = new THREE.Mesh(box, far);
      m.scale.set(6 + R() * 6, h, 8);
      m.position.set(x, h / 2 + 2, -150 - R() * 30);
      this.scenery.add(m);
      if (R() < 0.18) {
        const d = new THREE.Mesh(dome, far);
        d.scale.setScalar(3 + R() * 2);
        d.position.set(x, h + 2, m.position.z);
        this.scenery.add(d);
      } else if (R() < 0.15) {
        const t = new THREE.Mesh(box, far);
        t.scale.set(1.6, 14 + R() * 10, 1.6);
        t.position.set(x + 2, h + 2 + t.scale.y / 2, m.position.z);
        this.scenery.add(t);
      }
    }
    // far festival kites drifting in the distance
    for (let i = 0; i < 22; i++) {
      const look = { pattern: ["split", "circle", "band", "check", "border"][Math.floor(R() * 5)], c1: cloth[Math.floor(R() * cloth.length)], c2: "#FFFFFF" };
      const sm = new THREE.SpriteMaterial({ map: kiteTexture(look), color: st.night ? "#8890C0" : "#FFFFFF", fog: true, transparent: true, opacity: 0.9, rotation: Math.PI / 4 });
      const s = new THREE.Sprite(sm);
      const base = new THREE.Vector3(-110 + R() * 220, 34 + R() * 60, -90 - R() * 80);
      s.scale.setScalar(2.2 + R() * 1.5);
      s.position.copy(base);
      this.scenery.add(s);
      this.farKites.push({ m: s, base, ph: R() * 6 });
      this.disposables.push(sm);
    }
    // sky lanterns at night
    if (st.night) {
      const lt = glowTex("rgba(255,230,160,1)", "rgba(255,150,60,0.75)");
      this.disposables.push(lt);
      for (let i = 0; i < 16; i++) {
        const sm = new THREE.SpriteMaterial({ map: lt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
        const s = new THREE.Sprite(sm);
        s.position.set(-70 + R() * 140, 8 + R() * 70, -50 - R() * 110);
        s.scale.setScalar(1.6 + R() * 1.4);
        this.scenery.add(s);
        this.lanterns.push({ s, v: 0.8 + R() * 1.2, ph: R() * 6 });
        this.disposables.push(sm);
      }
    }
  }

  // ---- input -------------------------------------------------------------------------------

  /** Finger at screen position (CSS px); the kite flies to a point a little above it. */
  pointer(x: number, y: number): void {
    const r = this.canvas.getBoundingClientRect();
    const p = this.onPlane((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1, PLAYER_Z);
    this.finger = new THREE.Vector2(p.x, p.y + 2.4);
  }

  release(): void {
    this.finger = null;
  }

  /** A fresh kite for the player (spare or a second chance). */
  relaunch(): void {
    if (!this.me) return;
    const old = this.me;
    const k = this.addKite(this.def.me, true, "You", this.def.me.grade, 0.6, HAND.clone(), PLAYER_Z, this.def.me.agility);
    this.kites.splice(this.kites.indexOf(k), 1);
    this.kites.splice(this.kites.indexOf(old) + 1, 0, k);
    this.me = k;
    for (const [rk, p] of this.progress) if (rk) (p.mine = 0), (p.theirs = 0);
  }

  rivalsLeft(): number {
    return this.kites.filter((k) => !k.me && k.alive).length;
  }

  // ---- simulation --------------------------------------------------------------------------

  step(dt: number, playing: boolean): void {
    this.time += dt;
    const b = this.bounds;
    // gusts
    const wind = this.wind * (0.75 + 0.35 * Math.sin(this.time * 0.37) + 0.15 * Math.sin(this.time * 1.3));
    for (const k of this.kites) {
      if (!k.alive) {
        this.drift(k, dt, wind);
        continue;
      }
      if (k.me) this.steerMe(k, playing);
      else this.think(k, dt, playing);
      // fly toward the target with a little lag, drift with the wind, bob a bit
      const ax = (k.target.x - k.pos.x) * 6 - k.vel.x * 3.2 + wind * 2.2;
      const ay = (k.target.y - k.pos.y) * 6 - k.vel.y * 3.2 + Math.sin(this.time * 2.1 + k.phase) * 1.4;
      k.vel.x += ax * dt;
      k.vel.y += ay * dt;
      const sp = k.vel.length();
      if (sp > k.maxSpeed) k.vel.multiplyScalar(k.maxSpeed / sp);
      k.pos.addScaledVector(k.vel, dt);
      const sx = k.z / PLAYER_Z;
      k.pos.x = THREE.MathUtils.clamp(k.pos.x, b.x0 * sx * 1.05, b.x1 * sx * 1.05);
      k.pos.y = THREE.MathUtils.clamp(k.pos.y, k.mode === "launch" ? k.hand.y : b.y0 - 1, b.y1 + 1);
      k.speed = k.speed * 0.85 + k.vel.length() * 0.15;
      if (k.mode === "launch" && k.pos.y > b.y0 + 1) k.mode = "wander";
      k.bank = THREE.MathUtils.lerp(k.bank, THREE.MathUtils.clamp(-k.vel.x * 0.05, -0.6, 0.6), 0.12);
      k.mesh.position.set(k.pos.x, k.pos.y, k.z);
      k.mesh.rotation.set(-0.1 + k.vel.y * 0.01, 0, k.bank + Math.sin(this.time * 3 + k.phase) * 0.05);
      this.shapeString(k, 1);
    }
    if (playing && !this.peaceful) this.fights(dt);
    else if (this.peaceful) this.pench = null;
    this.updateSparks(dt);
    this.animateScenery(dt, wind);
    for (const k of this.kites) {
      k.str.update(this.camera.position);
      k.loose?.update(this.camera.position);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private steerMe(k: Kite, playing: boolean): void {
    if (this.autopilot) return this.think(k, 0, playing);
    if (k.mode === "launch") {
      k.target.copy(k.home);
      return;
    }
    if (this.finger) k.target.copy(this.finger);
    const b = this.bounds;
    k.target.x = THREE.MathUtils.clamp(k.target.x, b.x0, b.x1);
    k.target.y = THREE.MathUtils.clamp(k.target.y, b.y0, b.y1);
  }

  /** The string: from the hand to the kite, sagging more when slack. */
  private shapeString(k: Kite, tension: number): void {
    const a = k.hand;
    const e = new THREE.Vector3(k.pos.x, k.pos.y - 0.3 * k.mesh.scale.y, k.z);
    const len = a.distanceTo(e);
    const sag = (0.06 + 0.05 * (1 - Math.min(1, k.speed / 8))) * len * tension;
    for (let i = 0; i < SEG; i++) {
      const t = i / (SEG - 1);
      const p = k.str.pts[i];
      p.lerpVectors(a, e, t);
      p.y -= Math.sin(Math.PI * t) * sag;
      p.x += Math.sin(Math.PI * t) * this.wind * 0.6;
    }
  }

  /** Rival flyers (and the player's autopilot): wander, attack the other's string, saw, evade. */
  private think(k: Kite, dt: number, playing: boolean): void {
    const b = this.bounds;
    k.until -= dt || 1 / 60;
    k.phase += (dt || 1 / 60) * (k.me ? 5.5 : 2.2 + k.skill * 2.4);
    const foe = k.me ? this.nearestRival(k) : this.me?.alive ? this.me : null;
    if (k.mode === "launch") {
      k.target.copy(k.home);
      return;
    }
    if (k.until <= 0) {
      if (k.mode === "attack" || k.mode === "evade") {
        k.mode = "wander";
        k.until = (2 + Math.random() * 5) * (1.3 - k.skill) + (k.me ? 0 : 1.5);
      } else if (foe && (playing || this.peaceful) && (k.me || Math.random() < 0.35 + k.skill * 0.6)) {
        k.mode = "attack";
        k.until = 5 + Math.random() * 4 + k.skill * 3;
      } else {
        k.mode = "wander";
        k.until = 2 + Math.random() * 3;
      }
      if (k.mode === "wander") k.target.set(k.home.x + (Math.random() - 0.5) * 6, k.home.y + (Math.random() - 0.5) * 5);
    }
    if (k.mode === "attack" && foe) {
      // get onto the far side of the foe's string, at about the foe's height, then saw
      const fy = THREE.MathUtils.clamp(foe.pos.y - 3 - (1 - k.skill) * 2, b.y0 + 1, b.y1 - 1);
      const t = (fy - foe.hand.y) / Math.max(1, foe.pos.y - foe.hand.y);
      const fx = foe.hand.x + (foe.pos.x - foe.hand.x) * THREE.MathUtils.clamp(t, 0, 1);
      const side = Math.sign(k.hand.x - fx) || 1;
      const sx = k.z / PLAYER_Z;
      const saw = Math.sin(k.phase) * (k.me ? 3.4 : 1.6 + k.skill * 2.2);
      k.target.set((fx - side * (2.4 + k.skill)) * sx, fy + saw);
      const p = this.progress.get(k.me ? foe : k);
      // losing the pench? a clever flyer backs off
      if (p?.on && !k.me && p.mine > p.theirs + 0.3 && Math.random() < k.skill * 0.04) {
        k.mode = "evade";
        k.until = 1.5 + Math.random();
        k.target.copy(k.home);
      }
    } else if (k.mode === "evade") {
      k.target.copy(k.home);
    }
    k.target.x = THREE.MathUtils.clamp(k.target.x, b.x0 * 1.1, b.x1 * 1.1);
    k.target.y = THREE.MathUtils.clamp(k.target.y, b.y0, b.y1);
  }

  private nearestRival(k: Kite): Kite | null {
    let best: Kite | null = null;
    let bd = Infinity;
    for (const r of this.kites)
      if (!r.me && r.alive && r.mode !== "launch") {
        const d = r.pos.distanceTo(k.pos);
        if (d < bd) (bd = d), (best = r);
      }
    return best;
  }

  /** Strings crossing on screen = a pench. Whoever saws harder with the sharper string wins. */
  private fights(dt: number): void {
    const me = this.me;
    if (!me) return;
    const mine2 = me.alive && me.mode !== "launch" ? me.str.pts.map((p) => p.clone().project(this.camera)) : null;
    let show: World["pench"] = null;
    let sawing = false;
    for (const r of this.kites) {
      if (r.me || !r.alive) continue;
      let p = this.progress.get(r);
      if (!p) this.progress.set(r, (p = { mine: 0, theirs: 0, at: new THREE.Vector3(), on: false }));
      const hit = mine2 && r.mode !== "launch" ? this.cross(mine2, r.str.pts.map((q) => q.clone().project(this.camera)), me) : null;
      p.on = !!hit;
      if (hit) {
        p.at.copy(hit);
        const pull = (k: Kite) => 0.3 + 0.7 * Math.min(1, k.speed / 9);
        p.mine += dt * 0.5 * me.grade * pull(me);
        p.theirs += dt * 0.5 * r.grade * pull(r);
        sawing = true;
        if (Math.random() < dt * 40) this.spark(hit, Math.random() < 0.5 ? me.look.c2 : "#FFD166");
        if (p.mine >= 1) {
          this.cut(r, hit);
          this.progress.delete(r);
          continue;
        }
        if (p.theirs >= 1) {
          this.cut(me, hit);
          this.progress.clear();
          show = null;
          break;
        }
      } else {
        p.mine = Math.max(0, p.mine - dt * 0.35);
        p.theirs = Math.max(0, p.theirs - dt * 0.35);
      }
      if ((p.on || p.mine + p.theirs > 0.05) && (!show || p.mine + p.theirs > show.mine + show.theirs)) show = { k: r, mine: p.mine, theirs: p.theirs, at: p.at };
    }
    this.pench = show;
    if (sawing !== this.sawingNow) {
      this.sawingNow = sawing;
      this.ev.sawing(sawing);
    }
  }

  /** Where two projected strings cross (as a world point on the player's string), if they do. */
  private cross(a: THREE.Vector3[], b: THREE.Vector3[], me: Kite): THREE.Vector3 | null {
    for (let i = 2; i < a.length - 1; i++) {
      const p = a[i], p2 = a[i + 1];
      for (let j = 2; j < b.length - 1; j++) {
        const q = b[j], q2 = b[j + 1];
        const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y;
        const den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((q.x - p.x) * sy - (q.y - p.y) * sx) / den;
        const u = ((q.x - p.x) * ry - (q.y - p.y) * rx) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return me.str.pts[i].clone().lerp(me.str.pts[i + 1], t);
      }
    }
    return null;
  }

  private cut(k: Kite, at: THREE.Vector3): void {
    k.alive = false;
    k.gone = 0;
    k.spin = (Math.random() - 0.5) * 3;
    k.vel.set(this.wind * 3 + (Math.random() - 0.5) * 2, 0.5);
    // a loose bit of string stays tied to the cut kite
    k.loose = new Ribbon(8, (k.str.mesh.material as THREE.MeshBasicMaterial).color.getStyle(), k.str.width);
    this.scene.add(k.loose.mesh);
    for (let i = 0; i < 30; i++) this.spark(at, i % 2 ? k.look.c1 : k.look.c2, 5);
    const s = this.screen(new THREE.Vector3(k.pos.x, k.pos.y, k.z));
    if (k.me) {
      this.lostAny = true;
      this.ev.lost(s.x, s.y);
    } else {
      this.cuts += 1;
      this.ev.cut(k, s.x, s.y);
    }
  }

  /** A cut kite floats away on the wind, tumbling, its string falling slack. */
  private drift(k: Kite, dt: number, wind: number): void {
    k.gone += dt;
    k.vel.x += (wind * 2.6 - k.vel.x) * dt * 0.8;
    k.vel.y += (-1.1 - k.vel.y) * dt * 0.5;
    k.pos.addScaledVector(k.vel, dt);
    k.mesh.position.set(k.pos.x, k.pos.y, k.z);
    k.mesh.rotation.z += k.spin * dt;
    k.mesh.rotation.x = Math.sin(k.gone * 2) * 0.5;
    // the hand's end of the string falls and fades
    const fade = Math.max(0, 1 - k.gone / 1.6);
    const a = k.hand;
    for (let i = 0; i < SEG; i++) {
      const t = i / (SEG - 1);
      const p = k.str.pts[i];
      p.y -= t * dt * 9;
      p.x += Math.sin(t * 3 + k.gone) * dt * 0.5;
      if (i === 0) p.copy(a);
    }
    k.str.opacity = fade;
    if (k.loose) {
      const top = new THREE.Vector3(k.pos.x, k.pos.y - 1, k.z);
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        k.loose.pts[i].set(top.x - t * 3 * Math.sign(wind || 1) * 0.6 + Math.sin(k.gone * 3 + t * 4) * 0.4 * t, top.y - t * 4.5, top.z);
      }
      k.loose.opacity = Math.max(0, 1 - Math.max(0, k.gone - 5) / 2);
    }
    k.mesh.visible = k.gone < 8;
  }

  private spark(at: THREE.Vector3, color: string, speed = 3): void {
    const s = this.sparkData.find((x) => x.life <= 0);
    if (!s) return;
    s.p.copy(at);
    s.v.set((Math.random() - 0.5) * speed * 2, (Math.random() - 0.2) * speed * 2, (Math.random() - 0.5) * 2);
    s.life = 0.5 + Math.random() * 0.5;
    s.c.set(color);
  }

  private updateSparks(dt: number): void {
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = this.sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
    this.sparkData.forEach((s, i) => {
      if (s.life > 0) {
        s.life -= dt;
        s.v.y -= 9 * dt;
        s.p.addScaledVector(s.v, dt);
      }
      const on = s.life > 0 ? Math.min(1, s.life * 2) : 0;
      pos.setXYZ(i, s.p.x, s.p.y, s.p.z);
      col.setXYZ(i, s.c.r * on, s.c.g * on, s.c.b * on);
    });
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private animateScenery(dt: number, wind: number): void {
    for (const c of this.clouds) {
      c.position.x += wind * dt * 1.2;
      if (c.position.x > 180) c.position.x = -180;
      if (c.position.x < -180) c.position.x = 180;
    }
    for (const f of this.farKites) {
      f.m.position.set(f.base.x + Math.sin(this.time * 0.5 + f.ph) * 3, f.base.y + Math.sin(this.time * 0.8 + f.ph * 2) * 2, f.base.z);
      (f.m as THREE.Sprite).material.rotation = Math.PI / 4 + Math.sin(this.time + f.ph) * 0.15;
    }
    for (const l of this.lanterns) {
      l.s.position.y += l.v * dt;
      l.s.position.x += Math.sin(this.time * 0.6 + l.ph) * dt * 0.4 + wind * dt * 0.5;
      if (l.s.position.y > 90) l.s.position.y = 4;
    }
  }

  /** Is the player sawing a string right now (for sound)? */
  get sawing(): boolean {
    return this.sawingNow;
  }

  dispose(): void {
    this.ro.disconnect();
    for (const k of this.kites) this.removeKite(k);
    for (const d of this.disposables) d.dispose();
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}
