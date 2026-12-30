import * as THREE from '../lib/three.module.min.js';
// One instanced pool for every droplet, puff and sheet of spray. Positions are in the wave's moving frame.
export class Spray {
  constructor(tex, sky, max) {
    this.max = max; this.n = 0; this.head = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(max * 4); this.B = new Float32Array(max * 4); g.setAttribute('a', this.a = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('b', this.b = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage));
    this.V = new Float32Array(max * 3); this.L = new Float32Array(max * 6);      // life, maxLife, size, grow, alpha, drag
    this.u = { t: { value: tex }, uSun: sky.u.uSun, uSunCol: sky.u.uSunCol, uAmb: { value: new THREE.Color() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a,b; varying vec2 v; varying vec3 c; varying float al; uniform vec3 uSun,uSunCol,uAmb;
        void main(){ vec4 p=viewMatrix*vec4(a.xyz,1.); float r=b.y,k=floor(b.z); vec2 q=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy; p.xy+=q*a.w; float near=smoothstep(.25,1.6+a.w,-p.z); al=b.x*near; v=(position.xy*.5+.5)*.5+.5*vec2(mod(k,2.),1.-floor(k/2.));
        vec3 V=normalize(a.xyz-cameraPosition); float m=max(dot(V,uSun),0.); c=uSunCol*fract(b.z)*1.02*(.42+.9*pow(m,6.))+uAmb*b.w; gl_Position=projectionMatrix*p; if(al<.003) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'uniform sampler2D t; varying vec2 v; varying vec3 c; varying float al; void main(){ float k=texture2D(t,v).r*al; gl_FragColor=vec4(c*k,k); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; g.instanceCount = max;
  }
  // kind: 0 mist, 1 torn mist, 2 droplets, 3 sheet; lit 0..1 sunlight, amb 0..1
  add(x, y, z, vx, vy, vz, size, grow, life, alpha, kind, lit = .9, amb = .6, drag = .6) {
    const i = this.head; this.head = (i + 1) % this.max; const A = this.A, B = this.B, V = this.V, L = this.L;
    A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = size; B[i * 4 + 1] = Math.random() * 6.28; B[i * 4 + 2] = kind + Math.min(.98, lit); B[i * 4 + 3] = amb; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz;
    L.set([life, life, size, grow, alpha, drag], i * 6);
  }
  step(dt, vp, wind, wx = null, vz = 0) {
    const { A, B, V, L } = this;
    for (let i = 0; i < this.max; i++) { const l = L[i * 6]; if (l <= 0) { B[i * 4] = 0; continue; }
      const k = L[i * 6 + 5], f = Math.exp(-k * dt), age = 1 - l / L[i * 6 + 1], heavy = k < 1.2 ? 1 : 1 / k; V[i * 3] = wx === null ? V[i * 3] * f : (V[i * 3] - wx) * f + wx; V[i * 3 + 1] = V[i * 3 + 1] * f - 9.8 * heavy * dt * (k < 1.2 ? 1 : .35); V[i * 3 + 2] = (V[i * 3 + 2] - wind) * f + wind;
      A[i * 4] += (V[i * 3] - vp) * dt; A[i * 4 + 1] += V[i * 3 + 1] * dt; A[i * 4 + 2] += (V[i * 3 + 2] - vz) * dt; A[i * 4 + 3] = L[i * 6 + 2] * (1 + L[i * 6 + 3] * age); B[i * 4 + 1] += dt * .25 * (i & 1 ? 1 : -1);
      if (A[i * 4 + 1] < -.6) L[i * 6] = 0; else L[i * 6] = l - dt; B[i * 4] = L[i * 6 + 4] * Math.min(1, age * 9) * Math.pow(1 - age, 1.1); }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
  clear() { this.L.fill(0); }
}
