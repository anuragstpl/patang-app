// Kite designs: the patterns are painted on a small canvas (used as the 3D kite's texture and
// for the collection thumbnails) and the 3D kite is a bowed paper diamond with a small tassel.
import * as THREE from "three";

export interface Look {
  pattern: string;
  c1: string;
  c2: string;
}

/** Paints a pattern in a square where the kite's diamond is the inscribed diamond. */
export function paint(c: CanvasRenderingContext2D, s: number, k: Look): void {
  const C = (x: number) => x * s;
  c.save();
  c.fillStyle = k.c1;
  c.fillRect(0, 0, s, s);
  c.fillStyle = k.c2;
  switch (k.pattern) {
    case "split":
      c.fillRect(C(0.5), 0, C(0.5), s);
      break;
    case "circle":
      c.beginPath();
      c.arc(C(0.5), C(0.47), C(0.17), 0, Math.PI * 2);
      c.fill();
      break;
    case "eye":
      c.beginPath();
      c.ellipse(C(0.5), C(0.48), C(0.22), C(0.13), 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = k.c1;
      c.beginPath();
      c.arc(C(0.5), C(0.48), C(0.08), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#FDE047";
      c.beginPath();
      c.arc(C(0.5), C(0.48), C(0.035), 0, Math.PI * 2);
      c.fill();
      break;
    case "check":
      c.fillRect(0, 0, C(0.5), C(0.5));
      c.fillRect(C(0.5), C(0.5), C(0.5), C(0.5));
      break;
    case "band":
      c.fillRect(0, C(0.38), s, C(0.2));
      break;
    case "moon":
      c.beginPath();
      c.arc(C(0.5), C(0.47), C(0.2), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = k.c1;
      c.beginPath();
      c.arc(C(0.58), C(0.42), C(0.17), 0, Math.PI * 2);
      c.fill();
      break;
    case "sun": {
      c.beginPath();
      c.arc(C(0.5), C(0.48), C(0.13), 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = k.c2;
      c.lineWidth = C(0.035);
      c.lineCap = "round";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(C(0.5) + Math.cos(a) * C(0.18), C(0.48) + Math.sin(a) * C(0.18));
        c.lineTo(C(0.5) + Math.cos(a) * C(0.27), C(0.48) + Math.sin(a) * C(0.27));
        c.stroke();
      }
      break;
    }
    case "lotus":
      for (let i = -2; i <= 2; i++) {
        c.save();
        c.translate(C(0.5), C(0.6));
        c.rotate(i * 0.42);
        c.beginPath();
        c.ellipse(0, -C(0.16), C(0.065), C(0.17), 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      break;
    case "star": {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 ? C(0.09) : C(0.22);
        c.lineTo(C(0.5) + Math.cos(a) * r, C(0.5) + Math.sin(a) * r);
      }
      c.fill();
      break;
    }
    case "stripes":
      c.save();
      c.translate(C(0.5), C(0.5));
      c.rotate(Math.PI / 4);
      for (let i = -6; i <= 6; i += 2) c.fillRect(i * C(0.07), -s, C(0.07), s * 2);
      c.restore();
      break;
    case "border":
      c.fillRect(0, 0, s, s);
      c.fillStyle = k.c1;
      c.beginPath();
      c.moveTo(C(0.5), C(0.16));
      c.lineTo(C(0.84), C(0.5));
      c.lineTo(C(0.5), C(0.84));
      c.lineTo(C(0.16), C(0.5));
      c.closePath();
      c.fill();
      break;
  }
  c.restore();
}

const texCache = new Map<string, THREE.Texture>();

export function kiteTexture(k: Look): THREE.Texture {
  const key = `${k.pattern}|${k.c1}|${k.c2}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  paint(cv.getContext("2d")!, 128, k);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

/** A thumbnail of a kite as an <img>-ready data URL (the diamond only, transparent around). */
export function thumb(k: Look, size = 96): string {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d")!;
  c.save();
  c.beginPath();
  c.moveTo(size * 0.5, size * 0.02);
  c.lineTo(size * 0.96, size * 0.47);
  c.lineTo(size * 0.5, size * 0.92);
  c.lineTo(size * 0.04, size * 0.47);
  c.closePath();
  c.clip();
  paint(c, size, k);
  c.restore();
  c.strokeStyle = "rgba(40,25,10,0.55)";
  c.lineWidth = size * 0.025;
  c.beginPath();
  c.moveTo(size * 0.5, size * 0.02);
  c.lineTo(size * 0.5, size * 0.92);
  c.moveTo(size * 0.06, size * 0.4);
  c.quadraticCurveTo(size * 0.5, size * 0.2, size * 0.94, size * 0.4);
  c.stroke();
  c.fillStyle = k.c2;
  c.beginPath();
  c.moveTo(size * 0.5, size * 0.88);
  c.lineTo(size * 0.6, size * 0.99);
  c.lineTo(size * 0.4, size * 0.99);
  c.closePath();
  c.fill();
  return cv.toDataURL();
}

// The paper diamond: top, right, bottom, left and a centre pushed back so it bows like a real
// patang. UVs map the diamond into the painted square.
const P = [
  [0, 1.0, 0],
  [0.82, 0.06, -0.12],
  [0, -0.84, 0],
  [-0.82, 0.06, -0.12],
  [0, 0.06, -0.2],
];
function kiteGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const u = (p: number[]) => [0.5 + p[0] / 1.64, 0.5 + (p[1] - 0.08) / 1.84];
  const tri = (a: number, b: number) => {
    for (const i of [a, b, 4]) {
      pos.push(...P[i]);
      uv.push(...u(P[i]));
    }
  };
  tri(0, 3);
  tri(3, 2);
  tri(2, 1);
  tri(1, 0);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
let sharedGeo: THREE.BufferGeometry | null = null;
let tasselGeo: THREE.BufferGeometry | null = null;
let stickMat: THREE.LineBasicMaterial | null = null;
let stickGeo: THREE.BufferGeometry | null = null;

export function kiteMesh(k: Look, scale = 1.25): THREE.Group {
  sharedGeo ??= kiteGeometry();
  tasselGeo ??= new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, -0.78, 0.01, 0.2, -1.08, 0.01, -0.2, -1.08, 0.01], 3));
  stickMat ??= new THREE.LineBasicMaterial({ color: 0x3a2412, transparent: true, opacity: 0.7 });
  stickGeo ??= new THREE.BufferGeometry().setFromPoints(
    [new THREE.Vector3(0, 1.0, 0.01), new THREE.Vector3(0, -0.84, 0.01)].concat(
      Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        const x = -0.8 + 1.6 * t;
        return new THREE.Vector3(x, 0.06 + 0.32 * (1 - (2 * t - 1) ** 2), 0.005 - 0.12 * Math.abs(2 * t - 1));
      }),
    ),
  );
  const g = new THREE.Group();
  const paper = new THREE.Mesh(sharedGeo, new THREE.MeshBasicMaterial({ map: kiteTexture(k), side: THREE.DoubleSide }));
  const tassel = new THREE.Mesh(tasselGeo, new THREE.MeshBasicMaterial({ color: k.c2, side: THREE.DoubleSide }));
  const spine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.0, 0.01), new THREE.Vector3(0, -0.84, 0.01)]), stickMat);
  const bowPts = stickGeo.getAttribute("position");
  const bow = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from(bowPts.array).slice(6), 3)), stickMat);
  g.add(paper, tassel, spine, bow);
  g.scale.setScalar(scale);
  return g;
}

export function disposeKite(g: THREE.Group): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry !== sharedGeo && m.geometry !== tasselGeo) m.geometry.dispose();
    if ((o as THREE.Line).isLine && (o as THREE.Line).geometry !== stickGeo) (o as THREE.Line).geometry.dispose();
    const mat = (m as THREE.Mesh).material as THREE.Material | undefined;
    if (mat && mat !== stickMat) mat.dispose();
  });
}
