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


// No end card: the composition ends TAIL seconds after the last word (make_video.py), so the Short
// loops straight back into the opening line.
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
      {ready && <Caption words={props.words} keys={(props.plan.keys ?? []).map((k) => k.toLowerCase())} />}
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
