import assert from "node:assert/strict";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { mechanism } from "../src/rig.js";
for (const key of ["enduro", "sandstone", "slash", "slash-idler", "nomad", "nomad-idler", "stumpjumper", "stumpjumper-idler", "metav5", "metav5-idler", "intense951", "intense951-idler"]) {
  const raw = gunzipSync(fs.readFileSync("public/models/" + key + ".bin"));
  const data = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)));
  assert.equal(
    raw.length,
    4 + raw.readUInt32LE(0) + data.meshes.reduce((n, m) => n + m.vb + m.ib, 0),
  );
  const rig = mechanism(data);
  const tests = JSON.parse(fs.readFileSync("tools/" + key + ".test.json"));
  let err = 0,
    pitch = 0;
  for (const t of tests) {
    rig.solve(...t.input);
    for (const [part, m] of Object.entries(t.matrices)) {
      const diff = Math.max(
        ...m.map((x, i) =>
          Math.abs(x - rig.groups[part].matrixWorld.elements[i]),
        ),
      );
      if (diff > 0.002) console.log(part, diff, t.input);
      err = Math.max(diff, err);
    }
  }
  for (let i = 0; i <= data.rear * 4; i++) {
    rig.solve(i / 4, 0, 0, i * 12.21, 0);
    rig.pins.forEach(
      (p, k) =>
        (pitch = Math.max(
          pitch,
          Math.abs(12.7 - p.distanceTo(rig.pins[(k + 1) % data.count])),
        )),
    );
  }
  console.log(key, { err, pitch });
  assert(err < 0.002 && pitch < 0.26);
}
