import * as THREE from '../lib/three.module.min.js';
// One material for everything made by people (and trunks): eight photographed surfaces in a texture array, picked per vertex.
export const L = { plaster: 0, worn: 1, iron: 2, thatch: 3, plank: 4, coral: 5, cane: 6, bark: 7, plain: 8 };
const SIZE = [3, 3.4, 2.1, 2.3, 1.5, 2.2, 1.7, 1, 3], V3 = (...a) => new THREE.Vector3(...a);
const strip = (img, low) => { const w = low ? img.width / 2 : img.width, n = Math.round(img.height / img.width), c = document.createElement('canvas'); c.width = w; c.height = w * n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, w * n); const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, w, w * n).data.buffer), w, w, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; return t; };
export const surface = (walls, wallsN, low) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), a = strip(walls, low), b = strip(wallsN, 0);
  m.onBeforeCompile = s => { s.uniforms.tW = { value: a }; s.uniforms.tWN = { value: b };
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 aM; attribute vec2 aQ; attribute vec3 iA, iB; varying vec4 vM; varying vec2 vQ; varying vec3 vL;\nvoid main() {').replace('#include <color_vertex>', '#include <color_vertex>\n vM = aM; vQ = vec2(aQ.x, -aQ.y); vL = position; if (aM.y > 1.5) vColor.rgb *= iB; else if (aM.y > .5) vColor.rgb *= iA;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `precision highp sampler2DArray; uniform sampler2DArray tW, tWN; varying vec4 vM; varying vec2 vQ; varying vec3 vL;
      mat3 tfr(vec3 p, vec3 N, vec2 uv) { vec3 a = cross(dFdy(p), N), b = cross(N, dFdx(p)); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), s = d == 0. ? 0. : inversesqrt(d); return mat3(T * s, B * s, N); }
      void main() {`)
      .replace('#include <map_fragment>', `float ly = floor(vM.x + .5), pl = step(7.5, ly); if (pl > .5) ly = 0.; vec3 tx = texture(tW, vec3(vQ, ly)).rgb; tx = tx * tx / .36; if (pl > .5) tx = mix(vec3(1.), tx, .35); diffuseColor.rgb *= tx;
        if (ly < 1.5 && pl < .5) { float g = textureLod(tW, vec3(vQ * .23 + .2, 1.), 3.).g * .6 + textureLod(tW, vec3(vQ.yx * .71, 5.), 3.5).g * .4, up = vL.y + (g - .55) * 2.2; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.52, .47, .38), (1. - smoothstep(.0, 1.05, up)) * .75); float st = textureLod(tW, vec3(vQ.x * 1.3, vQ.y * .10, 5.), 2.).r; diffuseColor.rgb *= (1. - .16 * smoothstep(.62, .45, st) * smoothstep(1.2, 2.6, vL.y)) * (.86 + .24 * g); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.z + (.6 - tx.g * .6) * .15, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.w;')
      .replace('#include <normal_fragment_maps>', 'vec3 nm = texture(tWN, vec3(vQ, ly)).xyz * 2. - 1.; nm.y = -nm.y; nm.xy *= pl > .5 ? .15 : 1.15; normal = normalize(tfr(-vViewPosition, normal, vQ) * nm);'); };
  m.customProgramCacheKey = () => 'havit-build'; return m;
};
const col = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
// collects parts; every face gets its picture in metres, so nothing is stretched
export class Builder {
  constructor(far) { this.far = far; this.P = []; this.N = []; this.C = []; this.M = []; this.Q = []; this.U = []; }
  add(g, o) {
    if (this.far && o.near) return this; const n = o.uv ? g : (g.index ? g.toNonIndexed() : g); if (!o.uv && (o.l ?? 8) !== 8 || g.type === 'BoxGeometry') n.computeVertexNormals(); if (o.m) n.applyMatrix4(o.m); const p = n.attributes.position, N = n.attributes.normal, c = col(o.c ?? 0xffffff), S = SIZE[o.l ?? 8] * (o.s || 1), a = V3(), b = V3(), t = V3(), w = V3(), idx = n.index ? n.index.array : null, cnt = idx ? idx.length : p.count;
    for (let k = 0; k < cnt; k++) { const i = idx ? idx[k] : k; a.fromBufferAttribute(p, i); b.fromBufferAttribute(N, i); let u, v; if (o.uv) { u = n.attributes.uv.getX(i) / S; v = n.attributes.uv.getY(i) / S; } else { if (Math.abs(b.y) > .97) { u = a.x; v = -a.z; } else { t.set(b.z, 0, -b.x).normalize(); w.crossVectors(b, t); u = a.dot(t); v = a.dot(w); } if (o.rot) [u, v] = [v, u]; u = u / S + (o.off || 0); v = v / S + (o.off || 0) * .7; } const ao = o.ao ? o.ao(a) : 1; this.P.push(a.x, a.y, a.z); this.N.push(b.x, b.y, b.z); this.C.push(c[0] * ao, c[1] * ao, c[2] * ao); this.M.push(o.l ?? 8, o.t || 0, o.r ?? .85, o.k || 0); this.Q.push(u, v); }
    return this;
  }
  box(w, h, d, x, y, z, o) { const g = new THREE.BoxGeometry(w, h, d); if (o.ry) g.rotateY(o.ry); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); return this.add(g.translate(x, y, z), o); }
  cyl(r0, r1, h, x, y, z, o, n = 8) { const g = new THREE.CylinderGeometry(r1, r0, h, n); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); return this.add(g.translate(x, y, z), o); }
  // a bar between two points
  bar(a, b, r, o, n = 5) { const A = V3(...a), B = V3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())).setPosition(A.add(B).multiplyScalar(.5))); return this.add(g, o); }
  // gable end: triangle from eave to ridge, in the x = const plane
  gable(d, h, y, x, t, o) { const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]); return this.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - t / 2, y, 0), o); }
  done() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.P, 3], ['normal', this.N, 3], ['color', this.C, 3], ['aM', this.M, 4], ['aQ', this.Q, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
