import * as T from "three";
import { MeshoptDecoder as decoder } from "meshoptimizer/decoder";
import { mechanism } from "./rig.js";

// A small analytic photo studio. Reflections are evaluated per fragment to keep
// the curved carbon and brushed parts readable without loading an HDR panorama.
const paint = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader: `
    attribute vec3 tint;
    attribute vec2 surface;
    varying vec3 vNormal, vColor;
    varying vec2 vSurface;
    void main(){
      vec3 n=normal;
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        n=mat3(instanceMatrix)*n;
      #endif
      vNormal=normalMatrix*n;
      vColor=tint;vSurface=surface;
      gl_Position=projectionMatrix*modelViewMatrix*p;
    }`,
  fragmentShader: `
    varying vec3 vNormal, vColor;
    varying vec2 vSurface;
    float strip(vec3 r,vec3 dir,float gloss){
      return pow(max(0.,dot(r,normalize(dir))),gloss);
    }
    void main(){
      vec3 n=normalize(vNormal);
      if(!gl_FrontFacing)n=-n;
      vec3 r=reflect(vec3(0.,0.,-1.),n);
      float metal=vSurface.y, rough=vSurface.x;
      float gloss=2.+1.4/(rough*rough+.01);
      float key=max(dot(n,normalize(vec3(-.6,1.,.45))),0.);
      float fill=max(dot(n,normalize(vec3(.8,.35,.7))),0.);
      float light=.38+.32*n.y+.59*key+.34*fill;
      float rim=pow(1.-abs(n.z),4.);
      float box=strip(r,vec3(-.74,1.,.12),gloss)*1.4+strip(r,vec3(.45,.75,-.7),gloss)*1.6
       +strip(r,vec3(1.,.3,.45),gloss*1.4)*.76+strip(r,vec3(-.3,-.9,.28),gloss)*.33;
      float band=smoothstep(.16-rough*.28,.24+rough*.34,r.y)*(1.-smoothstep(.28,.33+rough*1.5,r.y));
      vec3 spec=mix(vec3(.048),vColor,metal);
      vec3 col=vColor*light*(1.-metal*.55)+spec*(.15+.25*metal+(.25+.38*r.y)*metal+
         (box+band*.58)*pow(1.-rough,1.6)*2.5)+vec3(.11*rim);
      col*=vec3(1.,1.004,1.018);
      gl_FragColor=vec4(col/(1.+max(col-.65,0.)),1.);
      #include <colorspace_fragment>
    }`,
});
async function readModel(key) {
  const version = key.startsWith("nomad") ? "?v=1.0.1" : "";
  const file = await fetch("./models/" + key + ".bin" + version);
  if (!file.ok) throw new Error("Model HTTP " + file.status);
  const [raw] = await Promise.all([
    new Response(
      file.body.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
    decoder.ready,
  ]);
  let offset = 4;
  const take = (n) => new Uint8Array(raw, (offset += n) - n, n);
  const rig = JSON.parse(
    new TextDecoder().decode(take(new DataView(raw).getUint32(0, true))),
  );
  const geometry = {};
  for (const { node, n, count, vb, ib } of rig.meshes) {
    const buf = new Uint8Array(n * 12),
      idx = new Uint32Array(count);
    decoder.decodeVertexBuffer(buf, n, 12, take(vb));
    decoder.decodeIndexBuffer(new Uint8Array(idx.buffer), count, 4, take(ib));
    const pos = new Float32Array(n * 3),
      normal = new Int8Array(n * 3),
      color = new Float32Array(n * 3),
      surface = new Uint8Array(n * 2);
    const xyz = new Int16Array(buf.buffer);
    for (let j = 0; j < n; j++) {
      const entry = rig.palette[buf[j * 12 + 9]];
      for (let k = 0; k < 3; k++) {
        pos[j * 3 + k] = xyz[j * 6 + k] / 32;
        normal[j * 3 + k] = buf[j * 12 + 6 + k];
        color[j * 3 + k] = entry[k];
      }
      surface[2 * j] = Math.round(entry[3] * 255);
      surface[2 * j + 1] = Math.round(entry[4] * 255);
    }
    const g = (geometry[node] = new T.BufferGeometry());
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.BufferAttribute(normal, 3, true));
    g.setAttribute("tint", new T.BufferAttribute(color, 3));
    g.setAttribute("surface", new T.BufferAttribute(surface, 2, true));
  }
  return { rig, geometry };
}
function chain(rig, geometry) {
  const { pins, root } = rig;
  const sizes = [pins.length / 2, pins.length / 2 - 1, 1];
  const parts = ["Inner plate", "Outer plate", "Quick link"].map((name, k) => {
    const part = new T.InstancedMesh(geometry[name], paint, sizes[k]);
    root.add(part);
    part.frustumCulled = false;
    return part;
  });
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3(),
    matrix = new T.Matrix4();
  return () => {
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i],
        q = pins[(i + 1) % pins.length];
      x.subVectors(q, p).multiplyScalar(1 / 12.7);
      z.set(-x.z, 0, x.x).normalize();
      y.crossVectors(z, x).normalize();
      matrix.makeBasis(x, y, z).setPosition(p);
      const last = i === pins.length - 1;
      parts[last ? 2 : i % 2].setMatrixAt(last ? 0 : i >> 1, matrix);
    }
    for (const part of parts) part.instanceMatrix.needsUpdate = true;
  };
}
const hoseMat = new T.MeshPhongMaterial({ color: 0x16171a, shininess: 12 });
function hose({ points, mode, radius }, rig) {
  const n = points[0].length,
    m = 8,
    g = new T.BufferGeometry();
  const path = points.map((arr) => arr.map((v) => new T.Vector3(...v)));
  const p = new T.BufferAttribute(new Float32Array(n * m * 3), 3);
  const normal = new T.BufferAttribute(new Float32Array(n * m * 3), 3);
  const ix = [];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j,
        b = i * m + ((j + 1) % m);
      ix.push(a, b, b + m, a, b + m, a + m);
    }
  g.setAttribute("position", p);
  g.setAttribute("normal", normal);
  g.setIndex(ix);
  const mesh = new T.Mesh(g, hoseMat);
  mesh.frustumCulled = false;
  (mode === "fork" ? rig.groups.Headset : rig.root).add(mesh);
  const v = path[0].map(() => new T.Vector3()),
    a = new T.Vector3(),
    b = a.clone(),
    u = a.clone(),
    w = a.clone();
  let last;
  return (state) => {
    const t = state[mode] * (path.length - 1);
    if (t === last) return;
    last = t;
    const i = Math.min(path.length - 2, Math.floor(t));
    v.forEach((o, j) => o.lerpVectors(path[i][j], path[i + 1][j], t - i));
    b.set(0, 1, 0);
    for (let j = 0; j < n; j++) {
      u.subVectors(
        v[Math.min(n - 1, j + 1)],
        v[Math.max(0, j - 1)],
      ).normalize();
      a.crossVectors(b, u).normalize();
      b.crossVectors(u, a).normalize();
      for (let k = 0; k < m; k++) {
        const r = (k * 2 * Math.PI) / m;
        w.copy(a).multiplyScalar(Math.cos(r)).addScaledVector(b, Math.sin(r));
        normal.setXYZ(j * m + k, w.x, w.y, w.z);
        w.multiplyScalar(radius).add(v[j]);
        p.setXYZ(j * m + k, w.x, w.y, w.z);
      }
    }
    p.needsUpdate = normal.needsUpdate = true;
  };
}
export async function buildBike(key) {
  const { rig: data, geometry } = await readModel(key);
  const rig = mechanism(data);
  for (const [name, group] of Object.entries(rig.groups))
    group.add(new T.Mesh(geometry[name], paint));
  const updateChain = chain(rig, geometry);
  const hoses = data.cables.map((c) => hose(c, rig));
  function update({ rear, fork, turn, crank, coast, ground }) {
    const row = rig.solve(rear, fork, turn, crank, coast, ground);
    updateChain();
    for (const update of hoses)
      update({
        rear: rear / data.rear,
        fork: fork / data.fork,
        turn: (turn + 35) / 70,
      });
    return row;
  }
  return { ...rig, update, data };
}
