import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { World, SKY_HOR } from "./engine/world";
import { Director, resolveShots, wordFrame } from "./engine/director";
import { FPS, Props, Word } from "./engine/plan";

const FONT = "Lilita One";
let fontPromise: Promise<void> | null = null;
const loadFont = () => {
  if (!fontPromise) {
    const ff = new FontFace(FONT, `url(${staticFile("LilitaOne-Regular.ttf")})`);
    fontPromise = ff.load().then((f) => { (document.fonts as any).add(f); });
  }
  return fontPromise;
};

const Scene: React.FC<{ props: Props }> = ({ props }) => {
  const f = useCurrentFrame();
  const { camera, scene, gl } = useThree();
  const dir = useMemo(() => {
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.fog = new THREE.Fog(SKY_HOR, 80, 330);
    return new Director(new World(), props.plan, props.words, props.total);
  }, [gl, scene, props]);
  const night = dir.shots[dir.shotAt(f)].fx?.includes("night");
  (scene.fog as THREE.Fog).color.set(night ? "#2a3460" : SKY_HOR);
  dir.update(f, camera as THREE.PerspectiveCamera);
  return <primitive object={dir.w.root} dispose={null} />;
};

const NUM = /^[0-9]+[%.,!?]*$|^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|twenty|hundred|thousand|million|zero)\b/i;
const Caption: React.FC<{ words: Word[]; keys: string[] }> = ({ words, keys }) => {
  const f = useCurrentFrame(), t = f / FPS;
  let i = -1;
  for (let k = 0; k < words.length; k++) if (words[k].s <= t + 0.02) i = k;
  if (i < 0) return null;
  const w = words[i], next = words[i + 1];
  const end = next ? Math.min(next.s, w.e + 0.35) : w.e + 0.35;
  if (t > end) return null;
  const txt = w.w.replace(/["“”]/g, "");
  const bare = txt.replace(/[^A-Za-z0-9']/g, "").toLowerCase();
  const key = NUM.test(bare) || keys.includes(bare);
  const age = f - Math.round(w.s * FPS);
  const pop = [0.8, 0.95, 1.08, 1.04, 1][Math.min(4, Math.max(0, age))];
  return (
    <div style={{ position: "absolute", top: "60%", width: "100%", textAlign: "center", transform: `scale(${pop})` }}>
      <span style={{ fontFamily: FONT, fontSize: 120, color: key ? "#ffd21f" : "#ffffff", letterSpacing: 2,
        WebkitTextStroke: "14px #000", paintOrder: "stroke fill", textShadow: "6px 8px 0 #000", textTransform: "uppercase" }}>{txt}</span>
    </div>
  );
};


// End card: like + subscribe, with a cursor that clicks both. Starts 0.6 s after the last word.
export const OUTRO_DELAY = 0.6;
export const outroStart = (words: Word[]) => Math.round((words[words.length - 1].e + OUTRO_DELAY) * FPS);
const Outro: React.FC<{ f: number; at: number }> = ({ f, at }) => {
  const t = f - at; if (t < 0) return null;
  const pop = (d: number) => (d < 0 ? 0 : d < 3 ? [0.6, 1.1, 1.04][d] : 1);
  const liked = t >= 16, subbed = t >= 33;
  // cursor path: from bottom right to LIKE (click at 16), then to SUBSCRIBE (click at 33)
  const lerp2 = (a: number[], b: number[], k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
  const P0 = [900, 1500], P1 = [330, 1010], P2 = [700, 1010];
  const cur = t < 16 ? lerp2(P0, P1, ease((t - 4) / 10)) : lerp2(P1, P2, ease((t - 19) / 11));
  const press = (t >= 14 && t < 18) || (t >= 31 && t < 35) ? 0.85 : 1;
  const btn = (txt: string, bg: string, fg: string, x: number, w: number, on: boolean, d: number) => (
    <div style={{ position: "absolute", left: x, top: 950, width: w, height: 120, borderRadius: 60, background: bg, border: "8px solid #000",
      boxShadow: "0 10px 0 #000", display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${pop(t - d) * (on && t < (txt === "LIKED" ? 20 : 37) ? 1.08 : 1)})` }}>
      <span style={{ fontFamily: FONT, fontSize: 62, color: fg, letterSpacing: 1 }}>{txt}</span>
    </div>);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "rgba(0,0,0,0.5)", opacity: Math.min(1, t / 6) }} />
      <div style={{ position: "absolute", top: 760, width: "100%", textAlign: "center", transform: `scale(${pop(t)})` }}>
        <span style={{ fontFamily: FONT, fontSize: 96, color: "#ffd21f", WebkitTextStroke: "12px #000", paintOrder: "stroke fill", textShadow: "6px 8px 0 #000" }}>MORE TOMORROW!</span>
      </div>
      {btn(liked ? "LIKED" : "LIKE", liked ? "#3d8fd6" : "#ffffff", liked ? "#ffffff" : "#1b1b1f", 150, 330, liked, 2)}
      {btn(subbed ? "SUBSCRIBED" : "SUBSCRIBE", subbed ? "#8a8f99" : "#e0304a", "#ffffff", 510, 440, subbed, 4)}
      {t >= 4 && (
        <svg width="90" height="120" viewBox="0 0 24 32" style={{ position: "absolute", left: cur[0], top: cur[1], transform: `scale(${press})`, transformOrigin: "0 0" }}>
          <path d="M2 2 L2 26 L8 20 L12 30 L16 28 L12 18 L20 18 Z" fill="#ffffff" stroke="#000" strokeWidth="2" strokeLinejoin="round" />
        </svg>)}
    </AbsoluteFill>
  );
};

export const Town: React.FC<Props> = (props) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("font"));
  useEffect(() => { loadFont().then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  const f = useCurrentFrame();
  const rs = useMemo(() => resolveShots(props.plan, props.words, props.total), [props]);
  const stickers = useMemo(() => rs.flatMap((s) => (s.stickers ?? []).map((k, j) => ({ ...k, at: k.w !== undefined ? Math.max(s.a, wordFrame(props.words, s.line, k.w)) : s.a + 3, j }))), [rs, props.words]);
  // overlays driven by the plan's fx
  const shots = rs;
  let flash = 0, alert = 0, confetti = false, rain = false, snow = false, hearts = false;
  const starts = shots.map((s) => s.a);
  let si = 0; for (let i = 0; i < starts.length; i++) if (starts[i] <= f) si = i;
  const s = shots[si], ts = f - starts[si];
  if (s.fx?.includes("flash") && ts < 5) flash = [0.95, 0.7, 0.45, 0.2, 0.05][ts];
  if (s.fx?.includes("redalert")) alert = 0.25 + 0.15 * Math.sin(f * 0.4);
  confetti = !!s.fx?.includes("confetti"); rain = !!s.fx?.includes("rain"); snow = !!s.fx?.includes("snow"); hearts = !!s.fx?.includes("hearts");
  return (
    <AbsoluteFill style={{ background: SKY_HOR }}>
      {ready && (
        <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ fov: 50, near: 0.2, far: 1500 }}>
          <Scene props={props} />
        </ThreeCanvas>
      )}
      {(confetti || rain || snow || hearts) && <Particles f={f} kind={confetti ? "confetti" : rain ? "rain" : snow ? "snow" : "hearts"} />}
      {alert > 0 && <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(255,0,0,0) 45%, rgba(255,0,0,1) 100%)", opacity: alert }} />}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
      {ready && stickers.map((k, i) => <StickerView key={i} k={k} f={f} />)}
      {ready && f < outroStart(props.words) && <Caption words={props.words} keys={(props.plan.keys ?? []).map((k) => k.toLowerCase())} />}
      {ready && <Outro f={f} at={outroStart(props.words)} />}
      {props.audio && <Audio src={staticFile(props.audio)} />}
    </AbsoluteFill>
  );
};

const Particles: React.FC<{ f: number; kind: string }> = ({ f, kind }) => {
  const n = kind === "rain" ? 90 : 60;
  const cols = ["#ffd21f", "#e0304a", "#3d8fd6", "#5fae5a", "#ff8fc0", "#ffffff"];
  const items = [];
  for (let i = 0; i < n; i++) {
    const r1 = (Math.sin(i * 12.9898) * 43758.5453) % 1, r2 = (Math.sin(i * 78.233) * 12345.678) % 1;
    const x = Math.abs(r1) * 1080, sp = kind === "rain" ? 60 : kind === "snow" ? 4 : 9 + Math.abs(r2) * 6;
    const y = ((Math.abs(r2) * 1920 + f * sp) % 2000) - 40;
    const style: React.CSSProperties = { position: "absolute", left: x + (kind === "snow" ? Math.sin(f * 0.05 + i) * 20 : 0), top: y };
    if (kind === "rain") items.push(<div key={i} style={{ ...style, width: 4, height: 60, background: "rgba(180,210,255,0.7)" }} />);
    else if (kind === "snow") items.push(<div key={i} style={{ ...style, width: 16, height: 16, borderRadius: 8, background: "#fff" }} />);
    else if (kind === "hearts") items.push(<div key={i} style={{ ...style, fontSize: 60, color: "#e0304a" }}>♥</div>);
    else items.push(<div key={i} style={{ ...style, width: 22, height: 14, background: cols[i % 6], transform: `rotate(${f * 9 + i * 40}deg)` }} />);
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{items}</AbsoluteFill>;
};

const StickerView: React.FC<{ k: { text: string; color?: string; at: number; dur?: number; size?: number; j: number }; f: number }> = ({ k, f }) => {
  const t = f - k.at, dur = k.dur ?? 30;
  if (t < 0 || t >= dur) return null;
  const pop = t < 3 ? 0.4 + (0.8 * t) / 3 : t < 6 ? 1.2 - (0.2 * (t - 3)) / 3 : 1;
  const out = dur - t < 4 ? (dur - t) / 4 : 1;
  const rot = (k.j % 2 ? 1 : -1) * 6 + Math.sin(t * 0.3) * 2;
  return (
    <div style={{ position: "absolute", top: "17%", width: "100%", textAlign: "center", transform: `scale(${pop * out * (k.size ?? 1)}) rotate(${rot}deg)` }}>
      <span style={{ fontFamily: FONT, fontSize: k.text.length > 6 ? 130 : 170, color: k.color ?? "#ffd21f",
        WebkitTextStroke: "18px #000", paintOrder: "stroke fill", textShadow: "10px 12px 0 #000" }}>{k.text}</span>
    </div>
  );
};
