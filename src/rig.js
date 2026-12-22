import * as T from "three";
const tau = 2 * Math.PI,
  rad = tau / 360;
const V = (...v) => new T.Vector3(...v);
export function mechanism(data) {
  const groups = {},
    axis = V(...data.axis).normalize();
  const big = data.rear !== 100,
    slash = data.rear === 160,
    frontRadius = data.frontRadius ?? (big ? 373 : 375),
    rearRadius = data.rearRadius ?? (big ? 373 : 345);
  for (const [name, node] of Object.entries(data.nodes)) {
    const part = (groups[name] = new T.Group());
    part.name = name;
    part.position.fromArray(node.position);
  }
  for (const [name, { parent }] of Object.entries(data.nodes))
    if (parent) groups[parent].add(groups[name]);
  const { Pitch, Headset, Slider, Front, Rear, Cassette } = groups;
  const chainring = data.teeth[0], crank = groups["Crank " + chainring + "T"],
    guide = groups["Guide " + data.teeth[2] + "T"],
    pulley = groups["Tension " + data.teeth[3] + "T"];
  const order = data.order ?? [0, 1, 2, 3];
  const pins = Array.from({ length: data.count }, () => V());
  const row = {},
    end = V(),
    frontPos = V();
  function solve(rear, fork, steer, crankDeg, coastDeg, ground = true) {
    const lower = Math.floor(rear),
      a = data.rows[lower],
      b = data.rows[Math.min(lower + 1, data.rear)];
    for (const field in a)
      row[field] = a[field] + (b[field] - a[field]) * (rear - lower);
    const angle = steer * rad,
      turn = crankDeg * rad,
      spin = (turn * chainring) / data.teeth[1];
    for (const name in groups)
      if (name in row) groups[name].rotation.y = row[name];
    Headset.quaternion.setFromAxisAngle(axis, angle);
    Slider.position.copy(axis).multiplyScalar(fork);
    frontPos
      .copy(Front.position)
      .add(Slider.position)
      .applyQuaternion(Headset.quaternion)
      .add(Headset.position);
    const dx = frontPos.x - row.x1,
      dz = frontPos.z - row.z1,
      span = Math.hypot(dx, dz);
    const h =
      frontRadius -
      rearRadius +
      rearRadius *
        (Math.sqrt(1 - (data.lean ?? (slash ? 0.191844 : big ? 0.1998 : 0.210681)) * Math.sin(angle) ** 2) - 1);
    const pitch = ground ? Math.atan2(dz, dx) - Math.asin(h / span) : 0;
    Pitch.rotation.y = pitch;
    Pitch.position.z = ground
      ? data.rows[0].z1 - row.z1 * Math.cos(pitch) + row.x1 * Math.sin(pitch)
      : 0;
    crank.rotation.y = turn;
    groups.R.rotation.y = groups.L.rotation.y = -turn - pitch;
    Cassette.rotation.y += spin;
    if (groups.Idler) groups.Idler.rotation.y += turn * chainring / data.teeth[4];
    guide.rotation.y -= (turn * chainring) / data.teeth[2];
    pulley.rotation.y += (turn * chainring) / data.teeth[3];
    Rear.rotation.y += spin + coastDeg * rad;
    Front.rotation.y =
      ((row.spin + spin + coastDeg * rad) * rearRadius +
        span -
        (data.wheelbase ?? (slash ? 1217 : big ? 1258 : 1280.351513))) /
      frontRadius;
    // Arc lengths use tooth pitches. Tangent runs include lateral chainline offsets.
    function circle(p, k, x) {
      const t =
        row["a" + k] +
        (data.sense[k] * tau * (x - row["s" + k])) / data.teeth[k];
      return p.set(
        row["x" + k] + data.radii[k] * Math.cos(t),
        data.lateral[k],
        row["z" + k] + data.radii[k] * Math.sin(t),
      );
    }
    const phase = row.phase - (chainring * turn) / tau;
    for (let i = 0; i < pins.length; i++) {
      const x = T.MathUtils.euclideanModulo(i + phase, data.count);
      let ix = order.length - 1;
      while (ix > 0 && row["s" + order[ix]] > x) ix--;
      const k = order[ix], j = order[(ix + 1) % order.length],
        exit = row["b" + k];
      circle(pins[i], k, Math.min(x, exit));
      if (x > exit)
        pins[i].lerp(circle(end, j, row["s" + j]), (x - exit) / row["d" + k]);
    }
    Pitch.updateMatrixWorld(true);
    return row;
  }
  return {
    solve,
    groups,
    pins,
    row,
    root: Pitch,
    groundZ: data.rows[0].z1 - rearRadius,
  };
}
