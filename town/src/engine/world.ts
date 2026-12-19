// The town: several sets built side by side (far apart, hidden from each other by fog). A plan picks a set per
// shot; the cast and the crowd are moved into whichever set is active. Painted-toon look (two-tone shading,
// black ink, saturated sky) adapted from playlikemen/roblox-reels-skill (MIT).
import * as THREE from "three";
import { box, toon, sign, canvasTex, ink, rng, INK } from "./kit";
import { Char, Look } from "./chars";
import { makeProp } from "./props";

export const SKY_TOP = "#3e7fd2", SKY_HOR = "#b8d0ec";
export const NIGHT_TOP = "#0c1430", NIGHT_HOR = "#2a3460";

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(SKY_TOP) }, hor: { value: new THREE.Color(SKY_HOR) } },
  vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: "uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.02,0.0,1.0); gl_FragColor = vec4(mix(hor, top, pow(h,0.8)),1.0); }",
});

const tileTex = (a: string, b: string, n = 8, rep = 30, round = 12) => {
  const t = canvasTex(512, 512, (g) => {
    g.fillStyle = b; g.fillRect(0, 0, 512, 512);
    const r = rng(7), s = 512 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = new THREE.Color(a); c.offsetHSL(0, 0, (r() - 0.5) * 0.05);
      g.fillStyle = "#" + c.getHexString();
      g.beginPath(); g.roundRect(x * s + (y % 2) * s * 0.5 * (round ? 1 : 0) + 4, y * s + 4, s - 8, s - 8, round); g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  return t;
};
const texMat = (t: THREE.Texture) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.65 });
/** wooden plank floor (classroom, prom hall) */
const plankTex = (a: string, b: string, rep = 6) => {
  const t = canvasTex(512, 512, (g) => {
    g.fillStyle = b; g.fillRect(0, 0, 512, 512);
    const r = rng(3);
    for (let row = 0; row < 8; row++) {
      let x = -r() * 200;
      while (x < 512) {
        const w = 140 + r() * 160, c = new THREE.Color(a); c.offsetHSL(0, 0, (r() - 0.5) * 0.08);
        g.fillStyle = "#" + c.getHexString(); g.fillRect(x + 2, row * 64 + 2, w - 4, 60);
        g.fillStyle = "rgba(0,0,0,0.05)"; for (let k = 0; k < 3; k++) g.fillRect(x + 10, row * 64 + 14 + k * 14, w - 30, 2);
        x += w;
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  return t;
};
const glowTextTex = (lines: string[], col: string, w = 1024, h = 640) => canvasTex(w, h, (g) => {
  g.fillStyle = "#0d2a6a"; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(80,160,255,0.35)"); gr.addColorStop(1, "rgba(20,40,120,0.1)");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = col; g.lineWidth = 16; g.shadowColor = col; g.shadowBlur = 30; g.strokeRect(14, 14, w - 28, h - 28);
  g.textAlign = "center"; g.textBaseline = "middle";
  lines.slice(0, 4).forEach((l, i) => {
    const size = i === 0 ? 110 : 72; g.font = `900 ${size}px "Lilita One", "DejaVu Sans", sans-serif`;
    g.fillStyle = i === 0 ? "#ffffff" : "#e8f4ff"; g.shadowColor = col; g.shadowBlur = 24;
    let txt = l.toUpperCase(); while (g.measureText(txt).width > w - 90 && txt.length > 4) txt = txt.slice(0, -1);
    g.fillText(txt, w / 2, i === 0 ? 120 : 250 + (i - 1) * 120);
  });
});

type B = { x: number; z: number; w: number; h: number; d: number; wall: string; roof: string; face: number };
const building = (root: THREE.Object3D, b: B, signText?: [string, string, string]) => {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z); g.rotation.y = b.face; root.add(g);
  box(g, b.w, b.h, b.d, b.wall, 0, b.h / 2, 0, 0.06);
  box(g, b.w + 0.3, 0.5, b.d + 0.3, "#e9e0cc", 0, b.h + 0.25, 0, 0.05);
  box(g, b.w + 0.2, 0.7, b.d + 0.2, "#8d8273", 0, 0.35, 0, 0.05);
  const rd = b.d + 0.6, rise = b.d * 0.32, rw = b.w + 0.6;
  const sh = new THREE.Shape(); sh.moveTo(-rd / 2, 0); sh.lineTo(rd / 2, 0); sh.lineTo(0, rise); sh.closePath();
  const rg = new THREE.ExtrudeGeometry(sh, { depth: rw, bevelEnabled: false }); rg.center();
  const roof = new THREE.Mesh(rg, toon(b.roof));
  roof.rotation.y = Math.PI / 2; roof.position.set(0, b.h + 0.5 + rise / 2, 0); roof.castShadow = true;
  ink(roof, rd, rise, rw, 0.06); g.add(roof);
  const zf = b.d / 2 + 0.05;
  for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (b.w / 3.2), y = b.h * (0.55 + row * 0.25);
    box(g, 1.6, 2.0, 0.2, "#efe6d2", x, y, zf, 0.04);
    box(g, 1.2, 1.6, 0.12, toon("#ffcf7a", 0.35), x, y, zf + 0.08, false);
  }
  box(g, 2.2, 3.4, 0.3, "#6b3f2a", 0, 2.4, zf, 0.05);
  if (signText) sign(g, signText[0], signText[1], signText[2], Math.min(b.w - 1.5, 8), 1.8, 0, b.h * 0.36 + 1.6, zf + 0.15);
  return g;
};
const tree = (root: THREE.Object3D, x: number, z: number, s = 1) => {
  box(root, 0.8 * s, 3 * s, 0.8 * s, "#7a5233", x, 1.5 * s, z, 0.05);
  box(root, 3.4 * s, 2.4 * s, 3.4 * s, "#5f9e3d", x, 3.8 * s, z, 0.06);
  box(root, 2.2 * s, 1.6 * s, 2.2 * s, "#6fb048", x, 5.6 * s, z, 0.06);
};
const lamp = (root: THREE.Object3D, x: number, z: number) => {
  box(root, 0.3, 6, 0.3, "#2f3540", x, 3, z, 0.04);
  box(root, 0.9, 1, 0.9, toon("#ffd98a", 0.6), x, 6.4, z, 0.05);
};
const bench = (root: THREE.Object3D, x: number, z: number, ry: number) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  box(g, 3.2, 0.25, 1, "#a8743f", 0, 1, 0, 0.04); box(g, 3.2, 0.8, 0.2, "#a8743f", 0, 1.6, -0.45, 0.04);
  box(g, 0.25, 1, 0.9, "#2f3540", -1.3, 0.5, 0, 0.03); box(g, 0.25, 1, 0.9, "#2f3540", 1.3, 0.5, 0, 0.03);
};
const cloud = (root: THREE.Object3D, x: number, y: number, z: number, s: number) => {
  const m = toon("#ffffff", 0.35);
  const parts: [number, number, number, number, number, number][] = [[0, 0, 0, 6, 2.2, 3.4], [-2.6, -0.4, 0.3, 3.6, 1.6, 3], [2.8, -0.3, -0.2, 4, 1.8, 3.2], [0.6, 1.2, 0, 3.4, 1.4, 2.6]];
  for (const [dx, dy, dz, w, h, d] of parts) { const b = box(root, w * s, h * s, d * s, m, x + dx * s, y + dy * s, z + dz * s, false); b.castShadow = false; b.receiveShadow = false; }
};
/** distant hills, a far skyline and clouds so no outdoor angle looks at an empty sky */
const backdrop = (root: THREE.Object3D, seed: number, skyline = true) => {
  const r = rng(seed);
  const hillCols = ["#6fae4a", "#5f9e3d", "#7fbf55", "#689f45"];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + r() * 0.2, rad = 120 + r() * 50, w = 50 + r() * 40, h = 14 + r() * 22;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(hillCols[i % 4]));
    hill.scale.set(w / 2, h, w / 2.6); hill.position.set(Math.cos(a) * rad, -1, Math.sin(a) * rad); hill.castShadow = false; root.add(hill);
  }
  if (skyline) {
    const cols = ["#e7c9a0", "#d9a98a", "#efe0bd", "#c7b48f", "#9fb8c9", "#e6b8b8", "#b8b0d8"];
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (1.05 + (i / 25) * 0.9) + r() * 0.03, rad = 78 + r() * 20, h = 10 + r() * 18, w = 8 + r() * 6;
      const b = box(root, w, h, 8, cols[i % 7], Math.cos(a) * rad, h / 2, Math.sin(a) * rad, 0.08); b.rotation.y = -a + Math.PI / 2; b.castShadow = false;
      box(root, w * 0.9, 1.2, 6, ["#9c4a3a", "#566a8c", "#7a5a3c"][i % 3], Math.cos(a) * rad, h + 0.6, Math.sin(a) * rad, false).rotation.y = -a + Math.PI / 2;
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, rad = 25 + r() * 110;
    cloud(root, Math.cos(a) * rad, 30 + r() * 28, Math.sin(a) * rad - 10, 1.4 + r() * 1.6);
  }
};
const room = (g: THREE.Object3D, w: number, d: number, h: number, wall: string, floor: THREE.Material, trim = "#ffffff") => {
  // A closed room: the back wall stays at z = -d/2 (spots depend on it); the room runs 14 units past z = +d/2 so
  // every camera position sits inside it, and a ceiling closes the top so upward shots never show empty sky.
  h = Math.max(h, 15); const front = d / 2 + 14, len = front + d / 2, mid = (front - d / 2) / 2;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, len), floor); fl.rotation.x = -Math.PI / 2; fl.position.z = mid; fl.receiveShadow = true; g.add(fl);
  box(g, w, h, 0.6, wall, 0, h / 2, -d / 2, false);
  box(g, 0.6, h, len, wall, -w / 2, h / 2, mid, false);
  box(g, 0.6, h, len, wall, w / 2, h / 2, mid, false);
  box(g, w, h, 0.6, wall, 0, h / 2, front, false);
  const ceil = box(g, w + 1, 0.6, len + 1, "#f7f2e8", 0, h + 0.3, mid, false); ceil.castShadow = false;
  box(g, w, 0.5, 0.7, trim, 0, 0.25, -d / 2 + 0.1, false);
  box(g, 0.7, 0.5, len, trim, -w / 2 + 0.1, 0.25, mid, false); box(g, 0.7, 0.5, len, trim, w / 2 - 0.1, 0.25, mid, false);
  box(g, w, 0.6, 0.7, trim, 0, h - 0.3, -d / 2 + 0.1, false);
  for (const z of [-d / 4, d / 4, d / 2 + 6]) for (const x of [-w / 4, w / 4]) { const l = box(g, 2.4, 0.3, 2.4, toon("#fff6d8", 0.7), x, h - 0.2, z, 0.03); l.castShadow = false; }
  // decorate the side and front walls so no angle lands on a bare wall
  const art = ["#e0304a", "#3d8fd6", "#5fae5a", "#f2c230", "#ff8fc0", "#7a5cff"];
  let k = 0;
  for (const sx of [-1, 1]) for (const z of [-d / 4, d / 4 - 2, d / 2 + 5]) {
    const x = sx * (w / 2 - 0.4);
    box(g, 0.2, 3.4, 4.2, "#6b4a2b", x, 6.5, z, 0.04);
    box(g, 0.25, 2.8, 3.6, art[k++ % 6], x, 6.5, z, false);
    box(g, 0.25, 1.2, 1.2, "#fff6d8", x, 6.9, z - 0.6, false);
  }
  for (const x of [-w / 4, w / 4]) { box(g, 5, 4.5, 0.3, "#ffffff", x, 7, front - 0.4, 0.04); box(g, 4.2, 3.7, 0.3, "#9fd3f0", x, 7, front - 0.5, false); }
  box(g, 0.2, 0.2, len, trim, -w / 2 + 0.4, 4, mid, false); box(g, 0.2, 0.2, len, trim, w / 2 - 0.4, 4, mid, false);
  return fl;
};
const boardCache = new Map<string, THREE.Texture>();
export const boardTex = (text: string) => {
  if (boardCache.has(text)) return boardCache.get(text)!;
  const t = canvasTex(1024, 512, (g) => {
    g.fillStyle = "#2e4a3a"; g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = "#a8743f"; g.lineWidth = 30; g.strokeRect(15, 15, 994, 482);
    g.fillStyle = "#f5f1e6"; g.textAlign = "center"; g.textBaseline = "middle";
    const words = text.toUpperCase().split(/\s+/); const lines: string[] = []; let cur = "";
    let size = 92; g.font = `900 ${size}px "Lilita One", "DejaVu Sans", sans-serif`;
    for (const w of words) { const n = cur ? cur + " " + w : w; if (g.measureText(n).width > 900 && cur) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur);
    if (lines.length > 3) { size = 64; g.font = `900 ${size}px "Lilita One", "DejaVu Sans", sans-serif`; }
    lines.slice(0, 4).forEach((l, i) => g.fillText(l, 512, 256 + (i - (Math.min(4, lines.length) - 1) / 2) * size * 1.1));
  });
  boardCache.set(text, t);
  return t;
};

const ceilingTiles = (g: THREE.Object3D, h: number, col = "#e9edf2") => {
  // grid of drop-ceiling tiles plus a few vents/light panels just under the ceiling
  for (let x = -14; x <= 14; x += 3.5) { const b = box(g, 0.12, 0.12, 40, "#c9ced6", x, h - 0.06, 6, false); b.castShadow = false; }
  for (let z = -13; z <= 27; z += 3.5) { const b = box(g, 30, 0.12, 0.12, "#c9ced6", 0, h - 0.06, z, false); b.castShadow = false; }
  for (const [x, z] of [[-7, -6], [7, -6], [-7, 6], [7, 6]]) { const b = box(g, 3, 0.2, 1.8, "#9aa2ad", x, h - 0.15, z, false); b.castShadow = false; }
  void col;
};
const bannerTex = (text: string) => canvasTex(1024, 224, (g) => {
  g.fillStyle = "#1a1420"; g.fillRect(0, 0, 1024, 224);
  g.strokeStyle = "#d9a64a"; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 204);
  g.fillStyle = "#f2d48a"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '900 120px "Lilita One", "DejaVu Sans", sans-serif';
  let t = text.toUpperCase(); while (g.measureText(t).width > 960 && t.length > 4) t = t.slice(0, -1);
  g.fillText(t, 512, 118);
});

export type SetDef = {
  name: string; root: THREE.Group; ox: number; interior: boolean;
  spots: Record<string, [number, number]>;
  wide: { p: [number, number, number]; l: [number, number, number] };
  floor: THREE.Mesh; floorMat: THREE.Material;
  board?: THREE.Mesh; boardKind?: "chalk" | "neon" | "banner"; crowdRing: [number, number][];
  // per-set lighting / grade (Dec 2026 cinematic look)
  light?: { sun: string; sunI: number; sky: string; ground: string; hemiI: number; rim: string; rimI: number };
  fog?: string; grade?: [number, number, number];
};
const DAY_LIGHT = { sun: "#ffe4bf", sunI: 3.1, sky: "#d6e6ff", ground: "#a8907a", hemiI: 1.35, rim: "#ffd6a8", rimI: 1.4 };

export const CAST_LOOKS: Record<string, Look> = {
  me: { skin: "#f0c09a", shirt: "#f2c230", pants: "#2f3a56", hair: "#3b2a20", hairStyle: "messy", shoes: "#e9eef2", socks: "#ffffff", belt: "#2a2a30", iris: "#8a5a22" },
  pip: { skin: "#f6d2b0", shirt: "#3fae5a", pants: "#4a3f35", hair: "#d9752b", hairStyle: "swoop", headwear: "cap", headColor: "#3d8fd6", collar: "#ffffff", iris: "#2f7a4a", shoes: "#c0392b" },
  mom: { skin: "#e2aa86", shirt: "#ffffff", jacket: "#e0506a", pants: "#3d4352", hair: "#4a2a1a", hairStyle: "long", iris: "#6a3a22" },
  dad: { skin: "#d9a07c", shirt: "#5a7fb0", pants: "#4a3f35", hair: "#2a1a10", hairStyle: "short", beard: "#2a1a10", belt: "#3a2a1a", collar: "#4a6f9c", blush: false },
  grandma: { skin: "#f6d0b4", shirt: "#f4ecf4", jacket: "#9a86a8", pants: "#6b5f78", hair: "#e0e0e0", hairStyle: "bun", glasses: true, iris: "#4a6a8a" },
  mayor: { skin: "#d9a07c", shirt: "#ffffff", jacket: "#5a2f7f", pants: "#2b2433", hair: "#9a9a9a", sash: "#e2b33c", headwear: "tophat", headColor: "#e2b33c", tie: "#e2b33c", blush: false },
  teacher: { skin: "#9a6342", shirt: "#e9eef2", jacket: "#7a5a3c", pants: "#2f3a56", hair: "#151515", hairStyle: "bald", tie: "#c0392b", glasses: true, blush: false },
  baker: { skin: "#f0c8a2", shirt: "#f4f1ea", pants: "#6b6f78", hair: "#6b5442", apron: "#ffffff", headwear: "chef" },
  sis: { skin: "#f6d2b0", shirt: "#ffffff", jacket: "#2a2340", lapel: "#7a5cff", pants: "#2a2340", skirt: "#2a2340", socks: "#ffffff", hair: "#1e1e5a", hairStyle: "long", headwear: "bow", headColor: "#ff5fa2", iris: "#e0a020" },
  bully: { skin: "#f1c6a6", shirt: "#c0392b", jacket: "#1b1b1f", pants: "#1b1b1f", hair: "#c9a35a", hairStyle: "spiky", belt: "#3a3a3a", iris: "#4a7a2a", blush: false },
  cop: { skin: "#b57a52", shirt: "#2c4a7a", pants: "#1b2440", hair: "#151515", headwear: "cap", headColor: "#1b2440", belt: "#111111", collar: "#2c4a7a", blush: false },
  king: { skin: "#f1c6a6", shirt: "#f2c230", jacket: "#8a1f2c", lapel: "#f4ecdc", pants: "#2b2433", hair: "#e8e8e8", hairStyle: "short", beard: "#e8e8e8", headwear: "crown", blush: false },
};

export class World {
  root = new THREE.Group();
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; rim: THREE.DirectionalLight;
  sky: THREE.Mesh;
  sets: Record<string, SetDef> = {};
  cast: Record<string, Char> = {};
  crowd: Char[] = [];
  lavaMat = new THREE.MeshStandardMaterial({ color: "#ff5a1f", emissive: new THREE.Color("#ff3a00"), emissiveIntensity: 1.2, roughness: 0.5 });
  setProps: THREE.Group[] = [];
  constructor() {
    const R = this.root;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat); this.sky.renderOrder = -10; R.add(this.sky);
    this.hemi = new THREE.HemisphereLight("#dfeeff", "#b49f80", 1.15); R.add(this.hemi);
    this.rim = new THREE.DirectionalLight("#ffd6a8", 1.4); R.add(this.rim); R.add(this.rim.target);
    this.sun = new THREE.DirectionalLight("#fff3dc", 2.4);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.radius = 4;
    const sc = this.sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 50; sc.bottom = -40; sc.near = 1; sc.far = 220;
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;
    R.add(this.sun); R.add(this.sun.target);
    const builders: [string, (g: THREE.Group) => any][] = [
      ["square", (g) => this.square(g)], ["street", (g) => this.street(g)], ["school", (g) => this.school(g)],
      ["home", (g) => this.home(g)], ["park", (g) => this.park(g)], ["shop", (g) => this.shop(g)], ["stage", (g) => this.stage(g)],
      ["prom", (g) => this.prom(g)], ["academy", (g) => this.academy(g)],
    ];
    builders.forEach(([name, fn], i) => {
      const g = new THREE.Group(); const ox = i * 420; g.position.x = ox; R.add(g);
      this.sets[name] = { name, root: g, ox, ...fn(g) };
    });
    for (const [id, look] of Object.entries(CAST_LOOKS)) { const c = new Char(look); this.cast[id] = c; R.add(c.root); }
    const r = rng(42);
    const shirts = ["#8a9bb0", "#b08a7a", "#7f9c86", "#a99a7a", "#9a86a8", "#c0a070", "#7a8fa0", "#b0907f", "#c07a8a", "#6f9fb0"];
    const skins = ["#f1c6a6", "#d9a07c", "#8d5a3b", "#e8b48f", "#b57a52", "#f0d0b0"];
    const styles: Look["hairStyle"][] = ["short", "pony", "long", "bun", "spiky", "short"];
    const heads: Look["headwear"][] = ["none", "cap", "none", "beanie", "none", "none", "bow"];
    for (let i = 0; i < 14; i++) {
      const c = new Char({ skin: skins[i % 6], shirt: shirts[i % 10], pants: ["#3d4352", "#4a3f35", "#2f3a56", "#5a4a6a"][i % 4], hair: ["#3b2a20", "#151515", "#7a4a2a", "#c9a35a"][i % 4], hairStyle: styles[i % 6], headwear: heads[i % 7], headColor: ["#3d8fd6", "#e0506a", "#5fae5a"][i % 3] });
      c.root.userData.seed = r() * 100; this.crowd.push(c); R.add(c.root);
    }
  }
  private ground(g: THREE.Group, mat: THREE.Material) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), mat); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; g.add(m);
    return m;
  }
  private ring(cx: number, cz: number, r: number, n: number, a0 = 200, a1 = 340): [number, number][] {
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) { const a = ((a0 + (a1 - a0) * (i / Math.max(1, n - 1))) * Math.PI) / 180; const rr = r + (i % 2) * 1.6; out.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); }
    return out;
  }
  square(g: THREE.Group) {
    const floorMat = texMat(tileTex("#d2c4a6", "#a8997c")); const floor = this.ground(g, floorMat);
    building(g, { x: -17, z: -23, w: 12, h: 11, d: 12, wall: "#e3d2a8", roof: "#b5523b", face: 0 }, ["BAKERY", "#f6ead0", "#8a3b22"]);
    building(g, { x: 0, z: -26, w: 14, h: 15, d: 14, wall: "#c98f6b", roof: "#4f5a7a", face: 0 }, ["TOWN HALL", "#2f3b5c", "#f6e7b8"]);
    building(g, { x: 17, z: -23, w: 12, h: 10, d: 12, wall: "#9fb8c9", roof: "#4b6b8a", face: 0 }, ["CANDY", "#ffe3f0", "#d0306a"]);
    for (let i = 0; i < 3; i++) box(g, 10 - i * 1.2, 0.4, 1.4, "#cfc5b4", 0, 0.2 + i * 0.4, -18.2 - i * 0.7, 0.04);
    const walls = ["#e7c9a0", "#d9a98a", "#efe0bd", "#c7b48f", "#e6d2b5", "#b9c7a7"], roofs = ["#9c4a3a", "#566a8c", "#7a5a3c", "#a2573f"];
    for (let i = 0; i < 4; i++) {
      building(g, { x: -36, z: -12 + i * 13, w: 12, h: 9 + (i % 2) * 2.5, d: 10, wall: walls[i], roof: roofs[i % 4], face: Math.PI / 2 });
      building(g, { x: 36, z: -12 + i * 13, w: 12, h: 10 - (i % 2) * 2, d: 10, wall: walls[(i + 2) % 6], roof: roofs[(i + 1) % 4], face: -Math.PI / 2 });
    }
    for (let i = 0; i < 6; i++) building(g, { x: -40 + i * 16, z: -48, w: 14, h: 13 + (i % 3) * 3, d: 12, wall: walls[i % 6], roof: roofs[i % 4], face: 0 });
    // fountain
    const f = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 1, 20), toon("#cfc5b4")); f.position.set(0, 0.5, -8); ink(f, 6.4, 1, 6.4, 0.05); g.add(f);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.2, 20), toon("#5fb8e8", 0.2)); w.position.set(0, 1.02, -8); g.add(w);
    box(g, 0.6, 2.6, 0.6, "#cfc5b4", 0, 1.8, -8, 0.04);
    [[-27, -10], [27, -10], [-27, 20], [27, 22], [-10, 26], [12, 27]].forEach(([x, z], i) => tree(g, x, z, 1 + (i % 2) * 0.2));
    [[-8, -12], [8, -12], [-14, 10], [14, 10]].forEach(([x, z]) => lamp(g, x, z));
    bench(g, -20, 6, Math.PI / 2); bench(g, 21, 4, -Math.PI / 2);
    backdrop(g, 11);
    return { interior: false, floor, floorMat, spots: { c: [0, 0], l: [-2.4, 0.5], r: [2.4, 0.5], back: [0, -4], front: [0, 4], hall: [0, -15], bakery: [-15, -14], candy: [15, -14], far_l: [-12, 2], far_r: [12, 2], fountain: [0, -4.5] } as Record<string, [number, number]>,
      wide: { p: [0, 9, 24], l: [0, 4, -6] } as SetDef["wide"], crowdRing: [...this.ring(0, -2, 9, 8), [-14, 6], [14, 6], [-9, -12], [9, -12], [-18, -2], [18, -3]] };
  }
  street(g: THREE.Group) {
    const floorMat = toon("#7fae55"); const floor = this.ground(g, floorMat);
    const road = box(g, 200, 0.05, 10, "#4a4d55", 0, 0.03, 4, false); road.receiveShadow = true;
    for (let i = -10; i < 10; i++) box(g, 3, 0.06, 0.4, "#f2f2f2", i * 8, 0.06, 4, false);
    box(g, 200, 0.3, 4, "#cfc8bb", 0, 0.15, -3, false);
    const cols = ["#e7c9a0", "#9fb8c9", "#e6b8b8", "#c7d9a7", "#f0e0b0", "#b8b0d8"];
    for (let i = -3; i <= 3; i++) building(g, { x: i * 15, z: -13, w: 11, h: 8 + (i & 1) * 2, d: 10, wall: cols[(i + 3) % 6], roof: ["#9c4a3a", "#566a8c", "#7a5a3c"][(i + 3) % 3], face: 0 });
    for (let i = -3; i <= 3; i++) { tree(g, i * 15 + 7, -6, 0.8); }
    for (let i = -3; i <= 3; i++) building(g, { x: i * 15, z: 26, w: 11, h: 8, d: 10, wall: cols[(i + 5) % 6], roof: "#7a5a3c", face: Math.PI });
    backdrop(g, 23);
    // a parked car
    const car = new THREE.Group(); car.position.set(-9, 0, 6.5); g.add(car);
    box(car, 6, 1.4, 3, "#e0304a", 0, 1.1, 0, 0.05); box(car, 3.4, 1.2, 2.8, "#e0304a", -0.3, 2.3, 0, 0.05); box(car, 3.2, 0.9, 2.9, "#9fd3f0", -0.3, 2.35, 0, false);
    [[-2, 1.5], [2, 1.5], [-2, -1.5], [2, -1.5]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 12), toon("#1b1b1f")); w.rotation.x = Math.PI / 2; w.position.set(x, 0.6, z); car.add(w); });
    return { interior: false, floor, floorMat, spots: { c: [0, -2], l: [-2.4, -2], r: [2.4, -2], door: [0, -6], road: [3, 4], far_l: [-13, -2], far_r: [13, -2], car: [-9, 3.5] } as Record<string, [number, number]>,
      wide: { p: [0, 8, 17], l: [0, 4, -4] } as SetDef["wide"], crowdRing: [[-10, -2], [-15, -3], [10, -2], [16, -2.5], [-20, -2], [20, -2], [-6, -4], [7, -4], [-24, -3], [24, -3], [-2, -4.5], [3, -4.5], [-12, 8], [12, 8]] };
  }
  school(g: THREE.Group) {
    // bright classroom: pale blue walls, plank floor, tiled ceiling with vents, blue-legged desks, a star-chart wall
    const floorMat = texMat(plankTex("#c8935a", "#8a5a33", 5)); const floor = room(g, 30, 26, 11, "#a9c8e8", floorMat, "#ffffff");
    box(g, 29.4, 2.2, 0.3, "#7fb0d8", 0, 1.1, -12.7, false); // wainscot
    ceilingTiles(g, 15);
    const bm = new THREE.MeshBasicMaterial({ map: boardTex("RULE #1: NO RUNNING") });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), bm); board.position.set(-2, 6.6, -12.6); g.add(board);
    box(g, 12.6, 6.6, 0.3, "#d9dde2", -2, 6.6, -12.85, false); box(g, 12.6, 0.3, 0.8, "#c0c6cc", -2, 3.4, -12.5, false);
    // star students wall
    sign(g, "STAR STUDENTS", "#2f6fd6", "#ffd21f", 7.4, 1.2, 9.6, 9.3, -12.6, 0, 70);
    const cards = ["#ff5a5a", "#ffd21f", "#ff8fc0", "#7cf08a", "#7ac8ff", "#ffb24a"];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) box(g, 2, 1.7, 0.12, cards[(r * 3 + c) % 6], 7.4 + c * 2.25, 7.6 - r * 2, -12.55, false);
    sign(g, "ABC", "#e0304a", "#ffffff", 4.2, 1.4, -14.6, 9.5, 2, Math.PI / 2, 110);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = (c - 1) * 6.5, z = r * 6 - 1.2;
      box(g, 3.4, 0.3, 2.3, "#e8c690", x, 2.1, z);
      box(g, 3.2, 0.5, 2.1, "#2f5fc0", x, 1.75, z);
      for (const dx of [-1.4, 1.4]) for (const dz of [-0.9, 0.9]) box(g, 0.16, 1.7, 0.16, "#2f5fc0", x + dx, 0.85, z + dz, false);
    }
    box(g, 6, 2.6, 2.5, "#8a5a33", -8, 1.3, -8); box(g, 6.2, 0.25, 2.7, "#b07a48", -8, 2.7, -8);
    // windows with a brick reveal on the right wall
    for (const z of [-6, 2]) { box(g, 0.3, 5, 5.4, "#ffffff", 14.6, 6.5, z, false); box(g, 0.3, 4.4, 4.8, toon("#cfe8ff", 0.5), 14.5, 6.5, z, false); box(g, 0.32, 0.2, 4.8, "#ffffff", 14.45, 6.5, z, false); }
    [[-14.6, 5, "#f2c230"], [-14.6, -3, "#3d8fd6"]].forEach(([x, z, c]) => box(g, 0.3, 2.4, 3.2, c as string, x as number, 6, z as number, false));
    return { interior: true, floor, floorMat, board, boardKind: "chalk" as const, spots: { c: [0, -4], board: [-2, -9.5], teacher: [-8, -5.5], desk1: [-6.5, 0], desk2: [0, 0], desk3: [6.5, 0], desk4: [-6.5, 6], desk5: [0, 6], desk6: [6.5, 6], l: [-2.4, -4], r: [2.4, -4], door: [11, -4] } as Record<string, [number, number]>,
      wide: { p: [0, 9.5, 14], l: [0, 4, -8] } as SetDef["wide"], crowdRing: [[-6.5, 1], [0, 1], [6.5, 1], [-6.5, 7], [0, 7], [6.5, 7], [-11, 3], [11, 3], [-11, 8], [11, 8], [-3.2, 4], [3.2, 4], [-9.5, -1], [9.5, -1]],
      light: { sun: "#fff1dc", sunI: 2.6, sky: "#e8f0ff", ground: "#b89a78", hemiI: 1.7, rim: "#ffffff", rimI: 0.8 }, fog: "#cfe0f2", grade: [1.02, 1.0, 0.98] as [number, number, number] };
  }
  prom(g: THREE.Group) {
    // party hall: warm sunset light, balloon clusters, string lights, a banner, confetti-friendly
    const floorMat = texMat(plankTex("#b0643a", "#6e3a22", 5)); const floor = room(g, 30, 26, 11, "#6a3226", floorMat, "#3a1a12");
    ceilingTiles(g, 15, "#3a1e18");
    // back wall: purple panelled doors with gold frames
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 6.4; box(g, 5.4, 9, 0.3, "#d9a64a", x, 5, -12.6, false); box(g, 4.8, 8.4, 0.35, "#5a2350", x, 5, -12.55, false); box(g, 4.8, 0.2, 0.4, "#d9a64a", x, 6.2, -12.5, false); box(g, 0.2, 8.4, 0.4, "#d9a64a", x, 5, -12.5, false); }
    const bm = new THREE.MeshBasicMaterial({ map: bannerTex("PROM NIGHT") });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.4), bm); board.position.set(0, 8.4, -11.6); g.add(board);
    // stage riser
    box(g, 24, 0.6, 5, "#7a3a22", 0, 0.3, -10);
    // balloon clusters
    const cols = ["#c8323c", "#e05a5a", "#f08a7a", "#b0283a", "#f2b0a0"];
    const balloons = (cx: number, cz: number, n: number, seed: number) => {
      const r = rng(seed);
      for (let i = 0; i < n; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(1.1 + r() * 0.7, 18, 14), new THREE.MeshStandardMaterial({ color: cols[i % 5], roughness: 0.32 }));
        b.position.set(cx + (r() - 0.5) * 4, 1.2 + r() * 10, cz + (r() - 0.5) * 2.5); b.scale.y = 1.12; b.castShadow = true; g.add(b);
      }
    };
    balloons(-8.5, -11, 16, 5); balloons(8.5, -11, 16, 9); balloons(-13, -2, 10, 13); balloons(13, 0, 10, 17);
    // string lights: two sagging strands of glowing bulbs
    const bulb = toon("#ffd98a", 0.9), wire = toon("#1b1b1f");
    for (const [y0, z] of [[11.6, -9], [10.8, -3], [12, 4]] as [number, number][]) {
      for (let i = 0; i <= 26; i++) {
        const u = i / 26, x = -14 + u * 28, y = y0 - Math.sin(u * Math.PI) * 1.6;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bulb); m.position.set(x, y - 0.18, z); g.add(m);
        if (i < 26) { const w = box(g, 1.08, 0.04, 0.04, wire, x + 0.54, y - Math.cos(u * Math.PI) * 0.1, z, false); w.castShadow = false; }
      }
    }
    return { interior: true, floor, floorMat, board, boardKind: "banner" as const,
      spots: { c: [0, -3], l: [-2.6, -3], r: [2.6, -3], stage: [0, -9.5], back: [0, -7], door: [11, 0], far_l: [-8, -2], far_r: [8, -2], front: [0, 3] } as Record<string, [number, number]>,
      wide: { p: [0, 7.5, 13], l: [0, 4.5, -8] } as SetDef["wide"], crowdRing: [[-7, -5], [7, -5], [-10, -1], [10, -1], [-5, 1], [5, 1], [-9, 4], [9, 4], [-3, 5], [3, 5], [-12, -6], [12, -6], [-6, 7], [6, 7]],
      light: { sun: "#ffb070", sunI: 2.4, sky: "#ffcf9a", ground: "#6a2a1a", hemiI: 1.25, rim: "#ff9a5a", rimI: 2.2 }, fog: "#e89a6a", grade: [1.1, 0.98, 0.86] as [number, number, number] };
  }
  academy(g: THREE.Group) {
    // hero academy hall: slate-blue walls, a glowing neon quest board, cyan floor strips, rank crests
    const floorMat = texMat(tileTex("#3a4660", "#252d40", 6, 8, 4)); const floor = room(g, 30, 26, 11, "#4a5a78", floorMat, "#38c8ff");
    ceilingTiles(g, 15, "#2a3350");
    const bm = new THREE.MeshBasicMaterial({ map: glowTextTex(["FINAL QUEST", "WIN THE RANK TRIALS", "REWARD: S-RANK POWER"], "#38c8ff") });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(13, 8.1), bm); board.position.set(0, 7.4, -12.55); g.add(board);
    const neon = toon("#38c8ff", 2.6), neonP = toon("#c040ff", 2.6), neonY = toon("#ffd21f", 2.4);
    for (const [w, h, x, y] of [[13.6, 0.18, 0, 11.5], [13.6, 0.18, 0, 3.3], [0.18, 8.4, -6.8, 7.4], [0.18, 8.4, 6.8, 7.4]] as number[][]) box(g, w, h, 0.2, neon, x, y, -12.45, false);
    for (const x of [-12, -10, 10, 12]) box(g, 0.25, 12, 0.25, neonP, x, 7, -12.4, false);
    for (const x of [-8, 8]) box(g, 0.3, 0.05, 30, neon, x, 0.03, 1, false);
    // rank crests on the side walls
    for (const [x, z, t] of [[-14.6, -4, "S"], [-14.6, 4, "A"], [14.6, -4, "B"], [14.6, 4, "C"]] as [number, number, string][]) {
      sign(g, t, "#1a2035", "#ffd21f", 2.6, 2.6, x, 7, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, 150);
      box(g, 0.2, 3, 3, neonY, x + (x < 0 ? -0.15 : 0.15), 7, z, false);
    }
    // training pillars
    for (const [x, z] of [[-10, -7], [10, -7]]) { box(g, 2, 4, 2, "#5a6a8a", x, 2, z); box(g, 2.1, 0.2, 2.1, neon, x, 4.05, z, false); }
    return { interior: true, floor, floorMat, board, boardKind: "neon" as const,
      spots: { c: [0, -3], l: [-2.6, -3], r: [2.6, -3], board: [0, -8.5], back: [0, -7], door: [11, 0], far_l: [-7, -2], far_r: [7, -2], front: [0, 3] } as Record<string, [number, number]>,
      wide: { p: [0, 8, 13], l: [0, 5, -8] } as SetDef["wide"], crowdRing: [[-7, -5], [7, -5], [-10, -1], [10, -1], [-5, 1], [5, 1], [-9, 4], [9, 4], [-3, 5], [3, 5], [-12, -6], [12, -6], [-6, 7], [6, 7]],
      light: { sun: "#9fc0ff", sunI: 1.6, sky: "#6a8adf", ground: "#2a2440", hemiI: 1.1, rim: "#c040ff", rimI: 2.6 }, fog: "#3a4a78", grade: [0.98, 1.0, 1.08] as [number, number, number] };
  }
  home(g: THREE.Group) {
    const floorMat = texMat(tileTex("#c79a6a", "#a97e52", 4, 6, 0)); const floor = room(g, 30, 26, 11, "#f2e3c9", floorMat, "#ffffff");
    box(g, 8, 1.4, 3, "#5a7fb0", -6, 1.2, -9.5, 0.05); box(g, 8, 2.4, 0.9, "#4f6f9c", -6, 2.4, -10.8, 0.05); box(g, 0.9, 2, 3, "#4f6f9c", -10.2, 1.6, -9.5, 0.05); box(g, 0.9, 2, 3, "#4f6f9c", -1.8, 1.6, -9.5, 0.05);
    box(g, 5, 3.2, 0.3, "#1b1b1f", -6, 6.5, -12.6, 0.04); box(g, 4.6, 2.8, 0.1, "#3d6fa0", -6, 6.5, -12.4, false);
    box(g, 8, 3, 2.4, "#ffffff", 8, 1.5, -11.2, 0.05); box(g, 8.2, 0.3, 2.6, "#8a8f99", 8, 3.1, -11.2, 0.04); box(g, 2.6, 6.5, 2.4, "#e9eef2", 13, 3.25, -11.2, 0.05);
    box(g, 5, 0.3, 3, "#a8743f", 2, 2.4, -3, 0.04); [[-0.2, -4.2], [4.2, -4.2], [-0.2, -1.8], [4.2, -1.8]].forEach(([x, z]) => box(g, 0.3, 2.3, 0.3, "#6b4a2b", x, 1.15, z, false));
    box(g, 0.4, 6, 3.4, "#6b3f2a", 14.6, 3, 2, 0.04);
    box(g, 4, 3, 0.3, "#9fd3f0", 3, 6.5, -12.6, false);
    return { interior: true, floor, floorMat, spots: { c: [0, -2], couch: [-6, -8.5], kitchen: [7, -8.5], table: [2, -1], door: [12, 2], l: [-2.4, -2], r: [2.4, -2], tv: [-6, -10] } as Record<string, [number, number]>,
      wide: { p: [0, 9, 15], l: [0, 4, -7] } as SetDef["wide"], crowdRing: [[-10, 0], [10, 0], [-8, 4], [8, 4], [-12, -4], [12, -4], [0, 5], [-4, 5], [4, 5], [-11, 6], [11, 6], [-2, 7], [2, 7], [6, 6]] };
  }
  park(g: THREE.Group) {
    const floorMat = toon("#7fbf55"); const floor = this.ground(g, floorMat);
    const path = box(g, 4, 0.05, 80, "#d9c9a0", 0, 0.03, 0, false); path.receiveShadow = true;
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.2, 24), toon("#5fb8e8", 0.25)); pond.position.set(-14, 0.1, -10); g.add(pond);
    // slide
    box(g, 0.4, 6, 0.4, "#e0304a", 10, 3, -12, false); box(g, 0.4, 6, 0.4, "#e0304a", 12.5, 3, -12, false); box(g, 3, 0.3, 3, "#f2c230", 11.2, 6, -12, 0.04);
    const sl = box(g, 2.6, 0.3, 9, "#3d8fd6", 11.2, 3.2, -6.5, 0.04); sl.rotation.x = 0.62;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; tree(g, Math.cos(a) * (32 + (i % 3) * 5), Math.sin(a) * (28 + (i % 2) * 6) - 8, 1 + (i % 3) * 0.25); }
    bench(g, -5, -4, 0); bench(g, 5, 6, Math.PI);
    backdrop(g, 37);
    [[-30, -40, 1.6], [0, -50, 2], [30, -42, 1.7]].forEach(([x, z, s]) => tree(g, x, z, s));
    return { interior: false, floor, floorMat, spots: { c: [0, 0], l: [-2.4, 0], r: [2.4, 0], bench: [-5, -3], slide: [11.2, -2], pond: [-8, -6], far_l: [-12, 3], far_r: [12, 3], back: [0, -10] } as Record<string, [number, number]>,
      wide: { p: [0, 9, 24], l: [0, 3.5, -6] } as SetDef["wide"], crowdRing: this.ring(0, -2, 10, 14, 190, 350) };
  }
  shop(g: THREE.Group) {
    const floorMat = texMat(tileTex("#eef0f2", "#cfd4da", 6, 8, 0)); const floor = room(g, 30, 26, 11, "#d9eef0", floorMat, "#3d8fd6");
    const cols = ["#e0304a", "#f2c230", "#5fae5a", "#3d8fd6", "#ff8fc0", "#ff9a3c"];
    for (let s = 0; s < 2; s++) { const x = s ? 9 : -9; box(g, 3, 6, 10, "#f2f2f2", x, 3, -3, 0.05); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) box(g, 0.9, 0.9, 0.9, cols[(i + r + s) % 6], x + (s ? -1.6 : 1.6), 1.4 + r * 1.8, -7 + i * 1.6, 0.03); }
    box(g, 9, 3, 2.4, "#3d8fd6", 0, 1.5, -9.5, 0.05); box(g, 1.6, 1.2, 1.2, "#2b2b2b", 2.5, 3.6, -9.5, 0.04);
    sign(g, "SHOP", "#ffd21f", "#1b1b1f", 8, 2, 0, 8.5, -12.6, 0, 120);
    return { interior: true, floor, floorMat, spots: { c: [0, -3], counter: [0, -7.5], aisle: [-4.5, -1], r: [2.4, -3], l: [-2.4, -3], door: [0, 6] } as Record<string, [number, number]>,
      wide: { p: [0, 9, 15], l: [0, 4, -7] } as SetDef["wide"], crowdRing: [[-5, 2], [5, 2], [-3, 5], [3, 5], [-6, -5], [6, -5], [0, 4], [-7, 4], [7, 4], [-2, 7], [2, 7], [-5, 7], [5, 7], [0, 8]] };
  }
  stage(g: THREE.Group) {
    // Size comparisons: a height-chart wall (1 unit ~ 1 ft) on a field at the edge of town.
    const floorMat = toon("#8fcf5f"); const floor = this.ground(g, floorMat);
    const pad = box(g, 46, 0.1, 14, "#e9dcc0", 0, 0.05, -1, false); pad.receiveShadow = true;
    const chart = canvasTex(1024, 1024, (c) => {
      c.fillStyle = "#fffbe8"; c.fillRect(0, 0, 1024, 1024);
      const ft = 1024 / 48;
      for (let i = 0; i <= 48; i++) {
        const y = 1024 - i * ft; const major = i % 5 === 0;
        c.fillStyle = major ? "#1b1b1f" : "#8a8f99"; c.fillRect(0, y - (major ? 3 : 1), 1024, major ? 6 : 2);
        if (major && i > 0) { c.fillStyle = "#e0304a"; c.font = '900 30px "Lilita One", "DejaVu Sans", sans-serif'; c.textAlign = "left"; c.fillText(i + " FT", 10, y + 30); c.textAlign = "right"; c.fillText(i + " FT", 1014, y + 30); }
      }
    });
    const wallM = new THREE.MeshBasicMaterial({ map: chart });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), wallM); wall.position.set(0, 24, -8.6); g.add(wall);
    box(g, 49, 49, 0.6, "#3d8fd6", 0, 24.2, -9.1, 0.08).castShadow = false;
    box(g, 50, 1.2, 1.4, "#f2c230", 0, 48.8, -8.8, 0.05);
    for (const x of [-25, 25]) box(g, 1.4, 49, 1.4, "#f2c230", x, 24.5, -8.8, 0.05);
    backdrop(g, 53);
    [[-34, -14], [34, -14], [-30, 10], [30, 12]].forEach(([x, z], i) => tree(g, x, z, 1.2 + (i % 2) * 0.3));
    return { interior: false, floor, floorMat, spots: { c: [0, 0], l: [-2.4, 0], r: [2.4, 0], back: [0, -5], far_l: [-12, -2], far_r: [12, -2] } as Record<string, [number, number]>,
      wide: { p: [0, 7, 24], l: [0, 4, -2] } as SetDef["wide"], crowdRing: this.ring(0, 0, 11, 14, 200, 340) };
  }
  setBoard(set: SetDef, text: string) {
    const b = set.board; if (!b) return;
    const m = b.material as THREE.MeshBasicMaterial;
    const k = set.name + "|" + text; if (m.userData.k === k) return; m.userData.k = k;
    m.map = set.boardKind === "neon" ? glowTextTex(text.split("|"), "#38c8ff") : set.boardKind === "banner" ? bannerTex(text) : boardTex(text);
    m.needsUpdate = true;
  }
  /** a prop standing in a set (spawned per plan) */
  placeProp(setName: string, name: string, x: number, z: number, scale = 1) {
    const s = this.sets[setName]; const p = makeProp(name); p.scale.setScalar(scale * 2.2); p.position.set(x, 0, z); s.root.add(p); this.setProps.push(p); return p;
  }
  /** lights for the active set (night overrides) */
  light(set: SetDef, night: boolean) {
    const L = set.light ?? DAY_LIGHT;
    const sky = night ? NIGHT_TOP : set.light ? set.light.sky : SKY_TOP, hor = night ? NIGHT_HOR : set.fog ?? SKY_HOR;
    skyMat.uniforms.top.value.set(sky); skyMat.uniforms.hor.value.set(hor);
    this.hemi.color.set(night ? "#7f94d8" : L.sky); this.hemi.groundColor.set(night ? "#2a2440" : L.ground);
    this.hemi.intensity = night ? 0.7 : L.hemiI;
    this.sun.intensity = night ? 0.9 : L.sunI; this.sun.color.set(night ? "#9fb4ff" : L.sun);
    this.rim.intensity = night ? 1.6 : L.rimI; this.rim.color.set(night ? "#6f8cff" : L.rim);
    this.rim.position.set(set.ox - 20, 30, -50); this.rim.target.position.set(set.ox, 2, 0); this.rim.target.updateMatrixWorld();
  }
  setNight(on: boolean) { void on; }
}
export { INK };
