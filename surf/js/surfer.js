import * as THREE from '../lib/three.module.min.js';
import H from './human.js';
// Skinned human with a procedural surf stance. Group frame: +x nose of the board, +y up off the deck, -z the wave (goofy stance, facing it).
const v3 = (x, y, z) => new THREE.Vector3(x, y, z), dec = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
const mix = (a, b, t) => a + (b - a) * t;
function boardMesh() {
  const L = 1.88, NX = 64, NR = 28, P = [], UVs = [], I = [];
  const half = t => .245 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), t > 0 ? 2.15 : 3.1)), t > 0 ? .74 : .50), rock = t => .135 * Math.pow(Math.max(t, 0), 2.7) + .045 * Math.pow(Math.max(-t, 0), 2.3);
  for (let i = 0; i <= NX; i++) { const t = -Math.cos(i / NX * Math.PI), w = half(t) + .0015, th = .031 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 3.2)), .7) + .002;
    for (let j = 0; j <= NR; j++) { const a = j / NR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), z = Math.sign(c) * Math.pow(Math.abs(c), .72) * w, y = Math.sign(s) * Math.pow(Math.abs(s), s > 0 ? .95 : .7) * th * (s > 0 ? 1.1 : .8) + rock(t); P.push(t * L / 2, y, z); UVs.push(s >= 0 ? (t + 1) / 4 : .5 + (t + 1) / 4, z / .5 + .5); } }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NR; j++) { const o = i * (NR + 1) + j, n = o + NR + 1; I.push(o, n, o + 1, o + 1, n, n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UVs, 2)); g.setIndex(I); g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 2048, 256);
  for (const o of [0, 1024]) { x.fillStyle = '#ff5a36'; x.beginPath(); x.moveTo(o + 690, 0); x.lineTo(o + 1024, 0); x.lineTo(o + 1024, 256); x.lineTo(o + 610, 256); x.fill(); x.fillStyle = '#12343f'; x.beginPath(); x.moveTo(o + 655, 0); x.lineTo(o + 676, 0); x.lineTo(o + 596, 256); x.lineTo(o + 575, 256); x.fill(); x.fillStyle = 'rgba(60,45,30,.55)'; x.fillRect(o, 126.5, 1024, 2); }
  x.fillStyle = '#23292c'; x.fillRect(60, 62, 150, 132); x.fillStyle = '#343c40'; for (let i = 0; i < 9; i++) x.fillRect(66 + i * 16, 66, 8, 124);          // traction pad
  x.globalAlpha = .5; for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < .5 ? '#fff' : '#e3dccb'; x.beginPath(); x.arc(230 + Math.random() * 380, 60 + Math.random() * 136, 1 + Math.random() * 3, 0, 7); x.fill(); } x.globalAlpha = 1;     // wax
  x.fillStyle = '#12343f'; x.font = '900 74px Karantina, Impact, sans-serif'; x.textAlign = 'center'; x.fillText('HAVIT', 1024 + 380, 152);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const b = new THREE.Group(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: .16, side: THREE.DoubleSide })); b.add(m);
  const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.quadraticCurveTo(-.04, -.09, -.105, -.115); fs.quadraticCurveTo(-.085, -.06, -.11, 0); const fg = new THREE.ExtrudeGeometry(fs, { depth: .005, bevelEnabled: false }), fm = new THREE.MeshStandardMaterial({ color: 0x12343f, roughness: .2 });
  for (const [px, pz] of [[-.60, .14], [-.60, -.145], [-.74, 0]]) { const f = new THREE.Mesh(fg, fm); f.position.set(px, .0, pz); b.add(f); }
  return b;
}
export class Surfer {
  constructor() {
    this.g = new THREE.Group(); this.board = boardMesh(); this.g.add(this.board);
    const g = new THREE.BufferGeometry(), q = dec(H.pos, Uint16Array), P = new Float32Array(H.n * 3); for (let i = 0; i < P.length; i++) P[i] = H.lo[i % 3] + q[i] / 65535 * (H.hi[i % 3] - H.lo[i % 3]);
    const nn = dec(H.nor, Int8Array), N = new Float32Array(H.n * 3); for (let i = 0; i < H.n; i++) for (let k = 0; k < 3; k++) N[i * 3 + k] = nn[i * 4 + k] / 127;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(dec(H.col, Uint8Array), 4, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(dec(H.si, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(dec(H.sw, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(dec(H.idx, Uint16Array), 1));
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol; varying vec4 vCol; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol=aCol; vRest=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vCol; varying vec3 vRest; float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));} float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
        .replace('#include <color_fragment>', `vec3 cc=pow(vCol.rgb,vec3(2.2)); float gr=nn(vRest*46.),tag=vCol.a*255.; cc*=.88+.24*gr;
          float ax=abs(vRest.x); if(tag>126.&&tag<134.){ float w=nn(vRest*420.)*.12+.94, band=smoothstep(.262,.264,ax)*(1.-smoothstep(.292,.294,ax))+smoothstep(.302,.304,ax)*(1.-smoothstep(.310,.312,ax)); cc=mix(cc,vec3(.86,.82,.74),band);
            float pan=smoothstep(.108,.111,ax+(vRest.y-1.1)*.10)*(1.-smoothstep(1.30,1.34,vRest.y))*(1.-smoothstep(.19,.2,ax)); cc=mix(cc,vec3(.012,.028,.042),pan)*w; }
          else if(tag>196.&&tag<204.){ float y=vRest.y; cc=mix(cc,vec3(.80,.43,.05),smoothstep(.655,.657,y)*(1.-smoothstep(.672,.674,y))); cc*=.9+.2*nn(vRest*300.); }
          else if(tag>224.){ float t=(tag-228.)/20.; vec2 h=vec2(vRest.x+sin(vRest.z*23.)*.004,vRest.y*.35); float k=nn(vec3(h.x*330.,h.y*330.,vRest.z*26.))*.6+nn(vec3(h.x*760.,h.y*760.,vRest.z*50.))*.4; float edge=nn(vRest*60.); if(k<.12+t*.62+.12*edge*step(.05,t)&&t>.02) discard; cc*=.35+1.9*k*(.4+t); }
          diffuseColor.rgb=cc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vCol.a>.88?.5:clamp(vCol.a*(.62+.6*nn(vRest*31.)),.12,1.);')
        .replace('#include <emissivemap_fragment>', 'float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.); totalEmissiveRadiance+=cc*rim*.12;');
    };
    this.bones = H.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; }); this.rest = H.heads.map(a => v3(...a)); this.R = H.bones.map(() => new THREE.Quaternion()); this.ix = Object.fromEntries(H.bones.map((n, i) => [n, i]));
    H.parents.forEach((p, i) => { const b = this.bones[i]; b.position.copy(this.rest[i]); if (p >= 0) { b.position.sub(this.rest[p]); this.bones[p].add(b); } });
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.frustumCulled = false; this.g.add(this.mesh);
    this.g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    this.s = { crouch: .4, twist: 0, lean: 0, tube: 0, air: 0, arms: 0, fall: 0, t: 0 }; this.pelvis = v3(0, 0, 0); this.pose();
  }
  basis(a, pole) { const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, pole).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); }
  aim(n, child, dir, pole, restPole) {
    const i = this.ix[n], a = this.rest[this.ix[child]].clone().sub(this.rest[i]); const m = this.basis(dir, pole).multiply(this.basis(a, restPole).transpose()); this.R[i].setFromRotationMatrix(m);
  }
  ik(root, up, low, end, target, pole, restPole) {
    const L1 = this.rest[this.ix[up]].distanceTo(this.rest[this.ix[low]]), L2 = this.rest[this.ix[low]].distanceTo(this.rest[this.ix[end]]);
    const d = target.clone().sub(root); let l = Math.min(d.length(), (L1 + L2) * .995); d.normalize(); const c = (L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), s = Math.sqrt(Math.max(0, 1 - c * c));
    const pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), j = root.clone().addScaledVector(d, L1 * c).addScaledVector(pp, L1 * s), e = root.clone().addScaledVector(d, l);
    this.aim(up, low, j.clone().sub(root), pole, restPole); this.aim(low, end, e.sub(j), pole, restPole);
  }
  pose() {
    const s = this.s, E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), R = this.R, ix = this.ix, r = Math.PI / 180;
    R.forEach(q => q.identity()); const c = s.crouch, tb = s.tube, w = Math.sin(s.t * 2.3) * .5 + Math.sin(s.t * 3.7) * .5;
    const yaw = 152 + s.twist * 16, bend = mix(14, 56, c) + tb * 6 + s.air * 10, side = -s.lean * 10;
    const pel = this.pelvis.set(-.07 + c * .02, .035 + mix(.90, .47, c) - tb * .02 + w * .008, .02 + c * .20);
    const Rp = E(yaw * r, bend * .62 * r, side * .4 * r), R1 = E((yaw - 6 + s.twist * 8) * r, bend * .78 * r, side * .6 * r), R2 = E((yaw - 14 + s.twist * 16) * r, bend * .95 * r, side * .8 * r), R3 = E((yaw - 24 + s.twist * 26) * r, bend * r, side * r);
    R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3;
    const at = (n, base, q) => this.rest[ix[n]].clone().sub(this.rest[ix[base]]).applyQuaternion(q);
    const p1 = pel.clone().add(at('spine_01', 'pelvis', Rp)), p2 = p1.clone().add(at('spine_02', 'spine_01', R1)), p3 = p2.clone().add(at('spine_03', 'spine_02', R2)), nk = p3.clone().add(at('neck_01', 'spine_03', R3));
    R[ix.neck_01] = E((yaw - 45 + s.twist * 14) * r, bend * .55 * r, side * .5 * r); R[ix.head] = E((yaw - 62 + s.twist * 20) * r, (6 + tb * -4 + c * 6) * r, side * .3 * r);
    // feet planted: left at the tail, right near the front
    const fF = v3(.33 - c * .02, .116, .045), fB = v3(-.50, .113, .05);
    const kF = v3(.30, .15, -1), kB = v3(.38 + .2 * c, .1, -1), rp = v3(0, 0, 1);
    this.ik(pel.clone().add(at('thigh_r', 'pelvis', Rp)), 'thigh_r', 'calf_r', 'foot_r', fF, kF, rp); this.ik(pel.clone().add(at('thigh_l', 'pelvis', Rp)), 'thigh_l', 'calf_l', 'foot_l', fB, kB, rp);
    const qF = E(146 * r, 0, 0), qB = E(172 * r, 0, 0); for (const [a, q] of [['foot_r', qF], ['ball_r', qF], ['foot_l', qB], ['ball_l', qB]]) R[ix[a]] = q;
    // arms
    const cl = n => { R[ix['clavicle_' + n]] = R3.clone(); return p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3)); };
    const sR = cl('r'), sL = cl('l'), a = s.arms, le = s.lean;
    const tR = v3(.50, -.13 + a * .20 - tb * .02 + w * .02 + le * -.16, -.20 - le * .12 + s.twist * -.10), tL = v3(-.46 + s.twist * .22, .0 + a * .26 + le * .22 - w * .02 - tb * .10, -.12 + tb * -.22 - s.twist * .26 + le * .1);
    if (s.air > .01) { tR.lerp(v3(.42, .28, -.18), s.air); tL.lerp(v3(-.30, -.38, -.16), s.air); }
    this.ik(sR, 'upperarm_r', 'lowerarm_r', 'hand_r', sR.clone().add(tR), v3(-.1, -.8, .55), v3(0, -.3, -1)); this.ik(sL, 'upperarm_l', 'lowerarm_l', 'hand_l', sL.clone().add(tL), v3(-.1, -.7, .6), v3(0, -.3, -1));
    H.bones.forEach((n, i) => { const h = /(index|middle|ring|pinky|thumb|hand)/.test(n); if (h) R[i] = R[ix['lowerarm_' + n.slice(-1)]].clone(); });
    for (const k of 'lr') { const cu = new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), (k === 'l' ? -1 : 1) * .22); for (const f of ['index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) { const i = ix[`${f}_0${n}_${k}`]; for (let m = 0; m < n; m++) R[i].multiply(cu); } }
    // world -> local
    const inv = new THREE.Quaternion(); H.parents.forEach((p, i) => { const b = this.bones[i]; if (p < 0) b.quaternion.copy(R[i]); else b.quaternion.copy(inv.copy(R[p]).invert()).multiply(R[i]); });
    this.bones[ix.pelvis].position.copy(pel).sub(this.rest[ix.Root]); this.bones[0].position.copy(this.rest[0]);
  }
}
