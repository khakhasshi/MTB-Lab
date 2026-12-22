import fs from "node:fs";
import { gzipSync } from "node:zlib";
import {
  MeshoptEncoder as encoder,
  MeshoptSimplifier as simplify,
} from "meshoptimizer";
await Promise.all([encoder.ready, simplify.ready]);
fs.mkdirSync("public/models", { recursive: true });
for (const key of ["enduro", "sandstone", "slash", "slash-idler", "nomad", "nomad-idler", "stumpjumper", "stumpjumper-idler", "metav5", "metav5-idler", "intense951", "intense951-idler"]) {
  if (process.argv[2] && process.argv[2] !== key) continue;
  const dir = ".work/" + key + "/";
  const rig = JSON.parse(fs.readFileSync(dir + "rig.json"));
  const chunks = [],
    palette = new Map();
  rig.meshes = rig.meshes.map((node, i) => {
    const read = (name, T) => {
      const b = fs.readFileSync(dir + i + name);
      return new T(b.buffer, b.byteOffset, b.length / 4);
    };
    const v = read(".v", Float32Array),
      original = read(".i", Uint32Array);
    const preciseLinks = key.startsWith("nomad") && ["Pitch", "Chainstays", "Seatstays", "Rocker"].includes(node);
    const detailed = preciseLinks || ["Headset", "Slider", "Air can", "Piston"].includes(node);
    const target =
      3 * Math.floor((original.length / 3) * (detailed ? 0.4 : 0.18));
    const [idx] = simplify.simplify(
      original,
      v,
      11,
      target,
      preciseLinks ? 0.04 : detailed ? 0.08 : 0.32,
      ["ErrorAbsolute", "Permissive"],
    );
    const [map, n] = encoder.reorderMesh(idx, true, true);
    const raw = Buffer.alloc(n * 12);
    for (let j = 0; j < map.length; j++) {
      if (map[j] === 0xffffffff) continue;
      const off = map[j] * 12;
      for (let k = 0; k < 3; k++) {
        raw.writeInt16LE(Math.round(v[j * 11 + k] * 32), off + 2 * k);
        raw.writeInt8(Math.round(127 * v[j * 11 + 3 + k]), off + 6 + k);
      }
      const mat = Array.from(v.subarray(j * 11 + 6, j * 11 + 11)).join(",");
      if (!palette.has(mat)) palette.set(mat, palette.size);
      raw[off + 9] = palette.get(mat);
    }
    const vb = encoder.encodeVertexBuffer(raw, n, 12);
    const ib = encoder.encodeIndexBuffer(
      new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength),
      idx.length,
      4,
    );
    chunks.push(vb, ib);
    return { node, n, count: idx.length, vb: vb.length, ib: ib.length };
  });
  rig.palette = [...palette.keys()].map((s) => s.split(",").map(Number));
  const header = Buffer.from(
    JSON.stringify(rig, (_, v) => (typeof v === "number" ? +v.toFixed(7) : v)),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  const output = gzipSync(Buffer.concat([size, header, ...chunks]), {
    level: 9,
  });
  fs.writeFileSync("public/models/" + key + ".bin", output);
  console.log(
    key,
    output.length,
    rig.meshes.reduce((n, m) => n + m.count / 3, 0),
    "triangles",
  );
}
