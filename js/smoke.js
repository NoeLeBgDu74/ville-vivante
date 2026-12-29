// Fumée de pneus : nuage de points à opacité et taille propres, une seule passe de dessin.
import * as THREE from 'three';
export function smoke(scene, N = 260) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(N * 3), A = new Float32Array(N), S = new Float32Array(N), L = Array.from({ length: N }, () => ({ t: 9, d: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
  for (const [n, a, k] of [['position', P, 3], ['aA', A, 1], ['aS', S, 1]]) g.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 700 }, c: { value: new THREE.Color(0xd9dbdd) } }, vertexShader: 'attribute float aA,aS;uniform float h;varying float v;void main(){v=aA;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(aS*h/max(.5,-p.z),260.);}', fragmentShader: 'uniform vec3 c;varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;float a=v*smoothstep(1.,.1,d);if(a<.004)discard;gl_FragColor=vec4(c,a);}' });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts); let k = 0;
  return { n: 0,
    puff(x, z, vx, vz, f = 1) { const q = L[k = (k + 1) % N]; q.t = 0; q.d = .9 + Math.random() * .9; q.f = f; q.x = x + (Math.random() - .5) * .25; q.z = z + (Math.random() - .5) * .25; q.y = .12; q.vx = vx * .25 + (Math.random() - .5) * .7; q.vz = vz * .25 + (Math.random() - .5) * .7; },
    update(dt, cam, H, light = 1) { mat.uniforms.h.value = H / (2 * Math.tan(cam.fov * Math.PI / 360)); mat.uniforms.c.value.setHex(0xd9dbdd).multiplyScalar(light); let n = 0; L.forEach((q, i) => { q.t += dt; const u = q.t / q.d; if (u >= 1) { A[i] = 0; return; } n++; const s = Math.exp(-dt * 1.6); q.vx *= s; q.vz *= s; q.x += q.vx * dt; q.z += q.vz * dt; q.y += dt * (.5 - u * .2); P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; A[i] = q.f * .6 * Math.min(1, u * 9) * (1 - u) ** 1.4; S[i] = .6 + u * 2.8; }); this.n = n; if (n || pts.visible) for (const a of Object.values(g.attributes)) a.needsUpdate = true; pts.visible = n > 0; } };
}
