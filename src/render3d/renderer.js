// The one renderer every 3D picture shares, and the sky and clouds they have in common.
import * as THREE from '../../vendor/three/three.module.js';
import { picture } from '../render/quality.js';

export const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
let bw = 0, bh = 0;
/** Make the drawing buffer fit a picture of this many pixels, or fewer on a machine that needs it. Returns the share of them that is drawn. */
export function fit(w, h) { const { scale } = picture(); w = Math.round(w * scale); h = Math.round(h * scale); if (w !== bw || h !== bh) { R.setPixelRatio(1); R.setSize(w, h, false); bw = w; bh = h; } return scale; }

export const cloudTexture = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 4, 64, 64, 63); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.55, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
// The sky, seen only by the level cameras: a warm horizon, blue above, and slow watercolour clouds
export function skyDome() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { time: { value: 0 }, gloom: { value: 0 } },
  vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }',
  fragmentShader: `varying vec3 d; uniform float time, gloom;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.7, 78.2))) * 4375.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() { vec3 n = normalize(d); float y = max(0., n.y);
      vec3 c = mix(vec3(.93, .87, .76), vec3(.86, .88, .80), smoothstep(0., .07, y)); c = mix(c, vec3(.47, .69, .79), smoothstep(.03, .36, y));
      vec2 q = n.xz / (y + .22) * 1.6 + time * .004; float k = noise(q) * .6 + noise(q * 2.3 + 4.) * .3 + noise(q * 5.) * .1;
      c = mix(c, vec3(1., .97, .90), smoothstep(.46, .66, k) * .75 * smoothstep(.0, .08, y));
      gl_FragColor = vec4(mix(c, vec3(.36, .41, .47), gloom * .75), 1.); }` }));
  dome.frustumCulled = false; dome.renderOrder = 2; // last of the solid things: only where there is nothing else
  return dome;
}
