// One-pass "cinematic" post effect (Dec 2026): depth of field focused on the shot's subject, a warm grade,
// a soft vignette and a little bloom on bright pixels (neon, auras, string lights). The scene is rendered
// into a target with a depth texture, then a single full-screen shader writes the final frame. One extra pass
// keeps CPU (SwiftShader) render time in check on GitHub Actions.
import * as THREE from "three";

const vert = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const frag = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform float near; uniform float far; uniform float focus; uniform float aperture; uniform float maxBlur;
uniform vec2 res; uniform float vig; uniform vec3 tint; uniform float bloom;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
float cocAt(float z){ return clamp(abs(z - focus) / max(z, 0.001) * aperture, 0.0, 1.0); }
void main(){
  float zc = viewZ(vUv);
  float c = cocAt(zc);
  float rad = c * maxBlur;
  vec3 col = texture2D(tColor, vUv).rgb;
  vec3 acc = col; float wsum = 1.0;
  vec3 glow = vec3(0.0);
  const float GA = 2.39996323;
  for (int i = 1; i < 20; i++) {
    float fi = float(i);
    float r = sqrt(fi / 20.0);
    vec2 off = vec2(cos(fi * GA), sin(fi * GA)) * r;
    // blur samples
    vec2 uv = vUv + off * rad / res;
    float zs = viewZ(uv);
    vec3 s = texture2D(tColor, uv).rgb;
    // do not let a sharp foreground smear onto the background behind it
    float w = (zs >= zc - 0.5 || cocAt(zs) * maxBlur >= r * rad) ? 1.0 : 0.0;
    acc += s * w; wsum += w;
    // wide, cheap bloom taps (fixed 26 px radius)
    vec3 b = texture2D(tColor, vUv + off * 26.0 / res).rgb;
    glow += max(b - 0.95, 0.0);
  }
  col = acc / wsum;
  col += glow / 19.0 * bloom;
  // ACES filmic tone map (Narkowicz fit), then a warm grade
  col *= 1.0;
  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  col = pow(col, vec3(1.0 / 2.2));
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, 1.12);
  col = col * tint + vec3(0.018, 0.010, 0.0) * (1.0 - l);
  vec2 q = vUv - 0.5; q.x *= 0.75;
  col *= 1.0 - vig * smoothstep(0.25, 0.85, length(q) * 1.25);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class Post {
  rt: THREE.WebGLRenderTarget;
  mat: THREE.ShaderMaterial;
  quad: THREE.Mesh;
  qs = new THREE.Scene();
  qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(w: number, h: number) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
    this.rt.depthTexture = new THREE.DepthTexture(w, h);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture },
        near: { value: 0.2 }, far: { value: 1500 }, focus: { value: 10 }, aperture: { value: 0.6 }, maxBlur: { value: 14 },
        res: { value: new THREE.Vector2(w, h) }, vig: { value: 0.32 }, tint: { value: new THREE.Vector3(1.04, 1.0, 0.95) }, bloom: { value: 1.6 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
  }
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, o: { focus: number; aperture: number; maxBlur?: number; tint?: [number, number, number]; vig?: number }) {
    const u = this.mat.uniforms;
    u.near.value = cam.near; u.far.value = cam.far;
    u.focus.value = o.focus; u.aperture.value = o.aperture; u.maxBlur.value = o.maxBlur ?? 14;
    if (o.tint) u.tint.value.set(...o.tint);
    u.vig.value = o.vig ?? 0.32;
    gl.setRenderTarget(this.rt);
    gl.render(scene, cam);
    gl.setRenderTarget(null);
    gl.render(this.qs, this.qc);
  }
}
