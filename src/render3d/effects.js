// Smoke, spray, fire, wakes and people: everything small that moves, rewritten into a few buffers each frame.
import * as THREE from '../../vendor/three/three.module.js';
import { linear, shaded } from './geometry.js';

/** Pass on to the graphics card only the part of a buffer that is in use. */
const send = (attribute, n) => { if (!n) return; attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * attribute.itemSize); attribute.needsUpdate = true; };

/** Soft round puffs that always face the viewer. Sizes are in world px. */
export class Puffs {
  constructor(max = 5000) {
    this.max = max; this.n = 0;
    const g = this.geometry = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { lens: { value: 1 } },
      vertexShader: 'attribute vec4 tint; attribute float size; uniform float lens; varying vec4 c; void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(size * lens / -p.z, 500.); }',
      fragmentShader: 'varying vec4 c; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(c.rgb, c.a * smoothstep(1., .25, r)); }' });
    this.points = new THREE.Points(g, this.material); this.points.frustumCulled = false; this.points.renderOrder = 4;
  }
  begin() { this.n = 0; }
  add(x, y, z, size, r, g, b, a) {
    if (this.n >= this.max || a <= 0.01) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = z; this.pos[i * 3 + 2] = y; this.size[i] = size;
    this.col[i * 4] = r / 255; this.col[i * 4 + 1] = g / 255; this.col[i * 4 + 2] = b / 255; this.col[i * 4 + 3] = a;
  }
  end() { this.geometry.setDrawRange(0, this.n); for (const k of ['position', 'tint', 'size']) send(this.geometry.attributes[k], this.n); }
}
/** Flat strips on the water: wakes and the line around a harbour. */
export class Ribbons {
  constructor(max = 9000) {
    this.max = max; this.n = 0;
    const g = this.geometry = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.alpha = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float a; void main() { a = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(.93, .98, 1., a); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  begin() { this.n = 0; }
  strip(x0, y0, w0, a0, x1, y1, w1, a1) {
    if (this.n + 6 > this.max) return;
    const m = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / m, ny = (x1 - x0) / m;
    const q = [[x0 + nx * w0, y0 + ny * w0, a0], [x0 - nx * w0, y0 - ny * w0, a0], [x1 + nx * w1, y1 + ny * w1, a1], [x1 - nx * w1, y1 - ny * w1, a1]];
    for (const k of [0, 1, 2, 2, 1, 3]) { const i = this.n++; this.pos[i * 3] = q[k][0]; this.pos[i * 3 + 1] = 0.35; this.pos[i * 3 + 2] = q[k][1]; this.alpha[i] = q[k][2]; }
  }
  end() { this.geometry.setDrawRange(0, this.n); send(this.geometry.attributes.position, this.n); send(this.geometry.attributes.alpha, this.n); }
}
/** Many copies of one small thing. */
export class Swarm {
  constructor(geometry, max, colours) {
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), max);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.max = max; this.n = 0; this.m = new THREE.Matrix4(); this.size = new THREE.Vector3();
    this.colours = colours.map(c => new THREE.Color(...linear(c)));
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, this.colours[i % colours.length]);
  }
  begin() { this.n = 0; }
  add(x, y, z, scale = 1, colour = -1, turn = 0, tall = 1) {
    if (this.n >= this.max) return;
    this.m.makeRotationY(-turn).scale(this.size.set(scale, scale * tall, scale)).setPosition(x, z, y); this.mesh.setMatrixAt(this.n, this.m);
    if (colour >= 0) this.mesh.setColorAt(this.n, this.colours[colour]);
    this.n++;
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; send(this.mesh.instanceMatrix, this.n); send(this.mesh.instanceColor, this.n); }
}
/** People walking about: many copies of each kind, whose arms and legs swing in the vertex shader. */
export class Crowd {
  constructor(geometries, max, shadows = true) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; attribute float stride;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sway * sin(stride); transformed.y += abs(cos(stride)) * .08;'); };
    this.kinds = geometries.map(g => { const mesh = new THREE.InstancedMesh(g, material, max), stride = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('stride', stride); mesh.frustumCulled = false; mesh.castShadow = shadows; mesh.receiveShadow = true; return { mesh, stride, n: 0 }; });
    this.max = max; this.m = new THREE.Matrix4();
  }
  begin() { for (const k of this.kinds) k.n = 0; }
  add(kind, x, y, z, turn, stride, scale) {
    const k = this.kinds[kind % this.kinds.length]; if (k.n >= this.max) return;
    this.m.makeRotationY(-turn).scale(size.setScalar(scale)).setPosition(x, z, y); k.mesh.setMatrixAt(k.n, this.m); k.stride.array[k.n++] = stride;
  }
  end() { for (const k of this.kinds) { k.mesh.count = k.n; k.mesh.visible = k.n > 0; send(k.mesh.instanceMatrix, k.n); send(k.stride, k.n); } }
}
const size = new THREE.Vector3();
/** Ships and boats, drawn together with all others of the same shape. */
export class Fleet {
  constructor(scene, material) { this.scene = scene; this.material = material; this.kinds = new Map(); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; }
  begin() { for (const k of this.kinds.values()) k.n = 0; }
  add(geometry, x, y, z, a, scale, roll, pitch) {
    let k = this.kinds.get(geometry);
    if (!k || k.n >= k.mesh.instanceMatrix.count) {
      const mesh = new THREE.InstancedMesh(geometry, this.material, k ? k.n * 2 : 8); mesh.frustumCulled = false; shaded(mesh);
      if (k) { mesh.instanceMatrix.array.set(k.mesh.instanceMatrix.array); this.scene.remove(k.mesh); k.mesh.dispose(); }
      this.scene.add(mesh); this.kinds.set(geometry, k = { mesh, n: k?.n ?? 0 });
    }
    const { o } = this; o.position.set(x, z, y); o.rotation.set(roll, -a, pitch); o.scale.setScalar(scale); o.updateMatrix(); k.mesh.setMatrixAt(k.n++, o.matrix);
  }
  end() { for (const k of this.kinds.values()) { k.mesh.count = k.n; k.mesh.visible = k.n > 0; send(k.mesh.instanceMatrix, k.n); } }
}
