// Small blocky props built from boxes. Held props attach to the right hand; the same builders place props in sets.
import * as THREE from "three";
import { box, toon, ink, sign } from "./kit";

type Build = (g: THREE.Group) => void;
const cyl = (g: THREE.Object3D, r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 12) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), toon(color));
  m.position.set(x, y, z); m.castShadow = true; ink(m, r * 2, h, r * 2, 0.035); g.add(m); return m;
};
const ball = (g: THREE.Object3D, r: number, color: string, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(color));
  m.position.set(x, y, z); m.castShadow = true; ink(m, r * 2, r * 2, r * 2, 0.03); g.add(m); return m;
};

const P: Record<string, Build> = {
  tub: (g) => { box(g, 3.2, 1.2, 1.7, "#f4f6f8", 0, 0.6, 0, 0.05); box(g, 2.9, 0.1, 1.4, "#7cc8f0", 0, 1.15, 0, false); for (const x of [-1.3, 1.3]) for (const z of [-0.6, 0.6]) box(g, 0.25, 0.4, 0.25, "#d9b25a", x, -0.05, z, 0.02); },
  tree: (g) => { box(g, 0.6, 3, 0.6, "#8a5a33", 0, 1.5, 0, 0.03); box(g, 2.8, 2.4, 2.8, "#4fae4a", 0, 4, 0, 0.04); for (let i = 0; i < 5; i++) box(g, 0.9, 0.35, 0.45, "#5fae5a", -1 + i * 0.5, 3 + (i % 2) * 0.9, 1.45, 0.02); },
  whale: (g) => { box(g, 6, 2.2, 2.4, "#3d6fa8", 0, 1.1, 0, 0.05); box(g, 5.6, 0.7, 2.2, "#c9d8e8", 0.1, 0.35, 0, false); box(g, 1.4, 0.4, 2.8, "#3d6fa8", -3.6, 1.6, 0, 0.04); box(g, 0.3, 0.3, 0.1, "#111", 2.3, 1.5, 1.22, false); },
  rubble: (g) => { [[-0.9, 0.3, 0.5], [0.6, -0.2, -0.6], [0.2, 0.7, 0.9], [-0.4, -0.8, -0.3], [1.1, 0.6, 0.2]].forEach(([x, z, r], i) => { const b = box(g, 1.1 - i * 0.12, 0.35, 0.8, i % 2 ? "#3a4660" : "#4a5a78", x, 0.12, z); b.rotation.set(r * 0.5, r, r * 0.4); }); box(g, 3.4, 0.03, 0.12, "#0a0c14", 0, 0.02, 0, false).rotation.y = 0.5; box(g, 2.4, 0.03, 0.1, "#0a0c14", 0.6, 0.02, 0.4, false).rotation.y = -0.7; },
  crate: (g) => { box(g, 1.6, 1.6, 1.6, "#b07a45", 0, 0.8, 0, 0.04); box(g, 1.65, 0.2, 1.65, "#8a5a33", 0, 1.3, 0, false); },
  phone: (g) => { box(g, 0.5, 0.9, 0.1, "#1b1b1f", 0, 0.2, 0, 0.03); box(g, 0.42, 0.75, 0.02, "#5fd0ff", 0, 0.2, 0.06, false); },
  book: (g) => { box(g, 0.9, 1.1, 0.25, "#c0392b", 0, 0.2, 0, 0.03); box(g, 0.8, 1.0, 0.2, "#f5efe0", 0.06, 0.2, 0, false); },
  cake: (g) => { cyl(g, 0.6, 0.5, "#f5d0dc", 0, 0.2, 0.2); cyl(g, 0.62, 0.12, "#ffffff", 0, 0.5, 0.2); box(g, 0.08, 0.3, 0.08, "#ffd21f", 0, 0.75, 0.2, false); },
  candy: (g) => { box(g, 0.08, 0.9, 0.08, "#ffffff", 0, 0.3, 0, false); cyl(g, 0.38, 0.12, "#ff5fa2", 0, 0.9, 0, 20).rotation.x = Math.PI / 2; },
  ball: (g) => { ball(g, 0.45, "#e8553a", 0, 0.2, 0.3); },
  umbrella: (g) => { box(g, 0.08, 2.2, 0.08, "#2b2b2b", 0, 1.0, 0, false); const c = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.8, 8), toon("#3d8fd6")); c.position.y = 2.2; ink(c, 3.2, 0.8, 3.2, 0.04); g.add(c); },
  money: (g) => { for (let i = 0; i < 3; i++) box(g, 0.9, 0.06, 0.45, "#5fae5a", 0, 0.1 + i * 0.07, 0.2, 0.02); },
  trophy: (g) => { cyl(g, 0.3, 0.15, "#6b4a2b", 0, 0, 0.2); box(g, 0.12, 0.4, 0.12, "#f2c230", 0, 0.25, 0.2, false); cyl(g, 0.35, 0.5, "#f2c230", 0, 0.65, 0.2); },
  flower: (g) => { box(g, 0.06, 0.9, 0.06, "#3f8f3a", 0, 0.4, 0.2, false); ball(g, 0.22, "#ff5fa2", 0, 0.95, 0.2); ball(g, 0.1, "#ffd21f", 0, 0.95, 0.38); },
  gift: (g) => { box(g, 0.8, 0.8, 0.8, "#7a5cff", 0, 0.3, 0.3, 0.03); box(g, 0.84, 0.82, 0.15, "#ffd21f", 0, 0.3, 0.3, false); },
  icecream: (g) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.7, 8), toon("#d9a35a")); c.rotation.x = Math.PI; c.position.y = 0.1; g.add(c); ball(g, 0.3, "#ffb3cf", 0, 0.55, 0); },
  pizza: (g) => { box(g, 0.9, 0.08, 0.9, "#f0b44c", 0, 0.1, 0.3, 0.03); ball(g, 0.1, "#c0392b", 0.2, 0.16, 0.3); ball(g, 0.1, "#c0392b", -0.2, 0.16, 0.45); },
  cup: (g) => { cyl(g, 0.25, 0.5, "#ffffff", 0, 0.2, 0.2); },
  sword: (g) => { box(g, 0.2, 0.4, 0.2, "#6b4a2b", 0, 0, 0, 0.02); box(g, 0.5, 0.1, 0.15, "#888", 0, 0.25, 0, 0.02); box(g, 0.14, 1.8, 0.06, "#d0d8e0", 0, 1.2, 0, 0.02); },
  wand: (g) => { box(g, 0.08, 1.2, 0.08, "#2b2b2b", 0, 0.5, 0, false); ball(g, 0.15, "#ffd21f", 0, 1.15, 0); },
  balloon: (g) => { box(g, 0.02, 2.5, 0.02, "#ffffff", 0, 1.2, 0, false); ball(g, 0.6, "#e0304a", 0, 2.8, 0); },
  broom: (g) => { box(g, 0.1, 2.4, 0.1, "#8a5a33", 0, 0.6, 0, false); box(g, 0.6, 0.6, 0.25, "#d9b25a", 0, -0.7, 0, 0.03); },
  megaphone: (g) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.45, 0.9, 12), toon("#f2f2f2")); c.rotation.x = Math.PI / 2; c.position.z = 0.5; ink(c, 0.9, 0.9, 0.9, 0.03); g.add(c); },
  clipboard: (g) => { box(g, 0.8, 1.0, 0.08, "#a8743f", 0, 0.2, 0.1, 0.03); box(g, 0.65, 0.8, 0.02, "#ffffff", 0, 0.15, 0.15, false); },
  burger: (g) => { cyl(g, 0.4, 0.15, "#d9a35a", 0, 0, 0.2); cyl(g, 0.42, 0.12, "#5a3420", 0, 0.13, 0.2); cyl(g, 0.4, 0.18, "#d9a35a", 0, 0.28, 0.2); },
  donut: (g) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.15, 8, 16), toon("#ff8fc0")); m.position.set(0, 0.3, 0.2); g.add(m); },
  key: (g) => { box(g, 0.1, 0.7, 0.06, "#f2c230", 0, 0.2, 0.1, false); ball(g, 0.2, "#f2c230", 0, 0.6, 0.1); },
  clock: (g) => { cyl(g, 0.5, 0.15, "#ffffff", 0, 0.4, 0.3, 20).rotation.x = Math.PI / 2; box(g, 0.05, 0.35, 0.02, "#111", 0, 0.5, 0.4, false); },
  heart: (g) => { ball(g, 0.3, "#e0304a", -0.18, 0.5, 0.2); ball(g, 0.3, "#e0304a", 0.18, 0.5, 0.2); const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 4), toon("#e0304a")); c.rotation.z = Math.PI; c.position.set(0, 0.2, 0.2); g.add(c); },
  backpack: (g) => { box(g, 1.2, 1.4, 0.6, "#3d8fd6", 0, 0.3, -0.3, 0.03); },
  lamp: (g) => { box(g, 0.1, 1.0, 0.1, "#2b2b2b", 0, 0.4, 0, false); box(g, 0.4, 0.4, 0.4, toon("#ffd98a", 0.8), 0, 1.0, 0, 0.03); },
  shovel: (g) => { box(g, 0.1, 2.0, 0.1, "#8a5a33", 0, 0.6, 0, false); box(g, 0.5, 0.6, 0.08, "#9aa4ad", 0, -0.6, 0, 0.03); },
  fish: (g) => { box(g, 0.9, 0.4, 0.2, "#ff9a3c", 0, 0.2, 0.2, 0.03); box(g, 0.3, 0.5, 0.1, "#ff9a3c", -0.55, 0.2, 0.2, 0.03); },
};
export const PROPS = Object.keys(P);

export const makeProp = (name: string): THREE.Group => {
  const g = new THREE.Group();
  const [kind, ...rest] = name.split(":");
  if (kind === "sign") {
    // sign:TEXT  -> a picket sign held up
    box(g, 0.12, 2.2, 0.12, "#8a5a33", 0, 0.8, 0, false);
    sign(g, (rest.join(":") || "!").toUpperCase(), "#fffbe8", "#1b1b1f", 2.6, 1.4, 0, 2.3, 0.1, 0, 70);
    return g;
  }
  (P[kind] ?? P.phone)(g);
  return g;
};
