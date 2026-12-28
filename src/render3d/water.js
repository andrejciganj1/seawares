// The sea: one flat plane whose colour, surf and transparency come from the depth beneath it.
import * as THREE from '../../vendor/three/three.module.js';
import { WORLD, TW } from '../config.js';
import { hf } from '../world/terrain.js';

/** `open` makes water that is deep everywhere, for scenes that are not on the map. */
export function makeWater(open = false) {
  const land = open ? [-1] : hf, side = open ? 1 : TW, half = new Uint16Array(land.length);
  for (let i = 0; i < land.length; i++) half[i] = THREE.DataUtils.toHalfFloat(land[i]);
  const depth = new THREE.DataTexture(half, side, side, THREE.RedFormat, THREE.HalfFloatType);
  depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { depth: { value: depth }, time: { value: 0 }, storm: { value: 0 }, drift: { value: new THREE.Vector2() }, from: { value: new THREE.Vector2(1, 0) }, to: { value: new THREE.Vector2(1, 0) }, blend: { value: 1 }, haze: { value: new THREE.Color() }, near: { value: 900 }, far: { value: 2400 }, sun: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: `varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `
      uniform sampler2D depth; uniform float time, storm, near, far, blend; uniform vec2 drift, from, to; uniform vec3 haze, sun; varying vec3 w;
      float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // Crests run across the wind: how much lighter or darker they make the water
      float crests(vec2 at, vec2 wind, float calm, float open) {
        vec2 p = vec2(dot(at, vec2(-wind.y, wind.x)), dot(at, wind));
        float swell = noise(vec2(p.x * .012, p.y * .03)), crest = noise(vec2(p.x * .05 + swell * 5., p.y * .16 + swell * 3.)) * .75 + noise(p * vec2(.17, .42) + 9.) * .25;
        return (swell - .5) * .035 + smoothstep(.70 - storm * .12, .78 - storm * .1, crest) * (.045 + storm * .13) * calm * open - smoothstep(.30, .22, crest) * .035 * calm;
      }
      void main() {
        vec2 uv = w.xz / ${WORLD.toFixed(1)}; float inside = step(0., min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)));
        float d = .18 - mix(-1., texture2D(depth, uv).r, inside);
        vec3 c = mix(vec3(.52, .83, .76), vec3(.16, .56, .60), smoothstep(0., .13, d)); c = mix(c, vec3(.075, .36, .47), smoothstep(.1, .5, d));
        c += (noise(w.xz * .006 + 3.) * .6 + noise(w.xz * .021) * .4 - .5) * .09;
        float away = distance(cameraPosition, w), calm = 1. - smoothstep(near * .7, far * .8, away);
        // When the wind has turned, crests facing the new way fade in over the old ones instead of swinging round
        float open = smoothstep(.03, .12, d), crest = crests(w.xz - drift, to, calm, open);
        if (blend < 1.) crest = mix(crests(w.xz - drift, from, calm, open), crest, blend);
        c += crest;
        float lap = sin(time * .9 + noise(w.xz * .02) * 6.) * .006, ragged = noise(w.xz * .07 + time * .15) * .02;
        float foam = smoothstep(.022, .010, d + ragged - .006 + lap) + .5 * smoothstep(.009, 0., abs(d - .048 - ragged - lap * 1.5));
        foam = clamp(foam, 0., 1.);
        c = mix(c, vec3(1., .98, .93), foam * .85);
        c = mix(c, vec3(dot(c, vec3(.33))) * vec3(.8, .92, .98), storm * .55);
        float a = max(mix(.6, 1., smoothstep(0., .12, d)), foam);
        gl_FragColor = vec4(mix(c, haze, smoothstep(near, far, away)), a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  return mesh;
}
