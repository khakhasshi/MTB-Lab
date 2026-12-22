import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  createElement,
  Bike,
  Pause,
  Play,
  Wind,
  RotateCw,
  RotateCcw,
  Rotate3d,
  Plus,
  Minus,
  Scan,
  Locate,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Link2,
  X,
  ArrowUpRight,
  CircleHelp,
  Github,
  Box,
  Disc3,
} from "lucide";
import { buildBike } from "./model.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => document.querySelectorAll(s);
const custom = (path) => [
  "svg",
  {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  },
  [["path", { d: path }]],
];
const icons = {
  Bike,
  Pause,
  Play,
  Wind,
  RotateCw,
  RotateCcw,
  Rotate3d,
  Plus,
  Minus,
  Scan,
  Locate,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Link2,
  X,
  ArrowUpRight,
  CircleHelp,
  Github,
  Box,
  Disc3,
  fork: custom(
    "M12 2v4M6 7q6-3 12 0M6 7v6m12-6v6M5 12h2v9H5zm12 0h2v9h-2zM7 16c2-5 8-5 10 0",
  ),
  shock: custom(
    "M17 6l2-2m-1-2 4 4M7 18l-2 2m-3-2 4 4M4 14l6 6m-4-8 8 4m-5-7 8 4m-5-7 8 4m-6-6 6 6M6 15 15 6M9 18l9-9",
  ),
};
const icon = (n) => createElement(icons[n]);
$$("[data-icon]").forEach((el) => el.replaceWith(icon(el.dataset.icon)));
const canvas = $("canvas"),
  stage = $("#stage"),
  spots = $("#spots"),
  load = $("#load");
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 5, 14000);
camera.up.set(0, 0, 1);
function fail(error) {
  console.error(error);
  load.hidden = false;
  $("#load strong").textContent = error.message.includes("WebGL")
    ? "请启用 WebGL 2 或换用支持硬件加速的浏览器"
    : "模型加载失败，请检查网络";
  $("#load span").hidden = true;
  $("#load button").hidden = false;
}
$("#load button").onclick = () => location.reload();
let renderer;
try {
  renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (e) {
  fail(e);
  throw e;
}
const orbit = new OrbitControls(camera, canvas);
orbit.minPolarAngle = 0.08;
orbit.maxPolarAngle = Math.PI - 0.08;
orbit.minZoom = 0.55;
orbit.maxZoom = 6;
orbit.enableDamping = true;
orbit.dampingFactor = 0.16;
orbit.zoomSpeed = 1.2;
orbit.screenSpacePanning = true;
const V = (...v) => new T.Vector3(...v);
const ambient = new T.HemisphereLight(0xffffff, 0xb9babc, 1.7);
ambient.position.set(0, 0, 1);
scene.add(ambient);
const sun = new T.DirectionalLight(0xffffff, 2);
sun.position.set(50, -80, 120);
scene.add(sun);
function shadow(w, h, opacity) {
  const g = new T.PlaneGeometry(w, h);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { amount: { value: opacity } },
    vertexShader:
      "varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "uniform float amount; varying vec2 v;void main(){gl_FragColor=vec4(.115,.12,.135,amount*exp(-dot(v,v)*21.));}",
  });
  const mesh = new T.Mesh(g, mat);
  scene.add(mesh);
  return mesh;
}
const shade = [
  shadow(2300, 540, 0.08),
  shadow(840, 300, 0.17),
  shadow(840, 300, 0.17),
  shadow(390, 120, 0.33),
  shadow(390, 120, 0.33),
];
const mid = V();
const defaults = () => ({
  fork: 0,
  rear: 0,
  turn: 0,
  rpm: 60,
  crank: 0,
  coast: 0,
  mode: "stop",
  sync: false,
  ground: true,
});
let state = defaults(),
  bike,
  model = "",
  view = "all",
  markers = true,
  demo = false,
  demoTime = 0,
  step = null,
  animation = null,
  dirty = true;
const cache = {},
  inputs = {};
const labels = {
  fork: "前叉压缩",
  rear: "后轮行程",
  turn: "车把转向",
  rpm: "踏频",
};
const measures = { fork: "mm", rear: "mm", turn: "°", rpm: "rpm" };
for (const name in labels) {
  const el = $("#" + name);
  el.classList.add("slider");
  el.innerHTML =
    '<label for="input-' +
    name +
    '"><span>' +
    labels[name] +
    '</span><span class="val"><strong></strong>' +
    measures[name] +
    '</span></label><input type="range" id="input-' +
    name +
    '"><div class="scale"></div>';
  const input = (inputs[name] = el.querySelector("input"));
  input.oninput = () => {
    if (!bike) return;
    stopDemo();
    state[name] = Number(input.value);
    if (name === "rpm") {
      if (!state.rpm) state.mode = "stop";
      else if (state.mode === "stop") state.mode = "pedal";
      step = null;
    }
    if (state.sync && (name === "fork" || name === "rear")) sync(name);
    drawUI();
    change();
  };
}
function sync(name) {
  const other = name === "fork" ? "rear" : "fork";
  state[other] = (state[name] * bike.data[other]) / bike.data[name];
}
function setup(fork, rear) {
  for (const [name, hi] of Object.entries({ fork, rear, turn: 35, rpm: 120 })) {
    const input = inputs[name];
    input.min = name === "turn" ? -35 : 0;
    input.max = hi;
    input.step = 1;
    $("#" + name + " .scale").innerHTML = (
      name === "turn"
        ? ["−35°", "0°", "+35°"]
        : ["0", hi + " " + measures[name]]
    )
      .map((x) => "<span>" + x + "</span>")
      .join("");
  }
}
function drawUI() {
  for (const [name, input] of Object.entries(inputs)) {
    input.value = state[name];
    const f = ((state[name] - input.min) / (input.max - input.min)) * 100;
    const l = name === "turn" ? Math.min(50, f) : 0,
      h = name === "turn" ? Math.max(50, f) : f;
    input.style.setProperty(
      "--fill",
      "linear-gradient(to right,#e8eaec 0% " +
        l +
        "%,var(--accent) " +
        l +
        "% " +
        h +
        "%,#e8eaec " +
        h +
        "% 100%)",
    );
    $("#" + name + " strong").textContent =
      (state[name] > 0 && name === "turn" ? "+" : "") + Math.round(state[name]);
  }
  $("#rpm label>span").textContent =
    state.mode === "coast" ? "等效踏频" : "踏频";
  $("#sync").setAttribute("aria-pressed", state.sync);
  $$("[data-mode]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.mode === state.mode),
  );
}
function change() {
  if (!bike) return;
  const before = targetPoint(view);
  const row = bike.update(state);
  if (view !== "all") {
    const delta = targetPoint(view).sub(before);
    camera.position.add(delta);
    orbit.target.add(delta);
    if (animation)
      for (const v of [
        animation.origin,
        animation.from,
        animation.aim,
        animation.to,
      ])
        v.add(delta);
  }
  $("#stroke").textContent = Math.abs(row.stroke).toFixed(1) + " mm";
  const { Rear, Front } = bike.groups;
  const r = Rear.getWorldPosition(V()),
    f = Front.getWorldPosition(V());
  shade.forEach((mesh, i) => {
    mesh.position.copy(i === 0 ? mid.lerpVectors(r, f, 0.5) : i % 2 ? r : f);
    mesh.position.z = bike.groundZ;
    mesh.rotation.z = i > 0 && i % 2 === 0 ? state.turn * 0.015 : 0;
  });
  dirty = true;
}
function stopDemo() {
  if (!demo) return;
  demo = false;
  state.mode = "stop";
  $("#play").classList.remove("running");
  $("#play svg").replaceWith(icon("Play"));
  $("#play span").textContent = "继续联动演示";
}
function toggleDemo() {
  if (!bike) return;
  if (demo) {
    stopDemo();
    drawUI();
    return;
  }
  step = null;
  demo = true;
  state.mode = "pedal";
  state.sync = false;
  if (!state.rpm) state.rpm = 60;
  $("#play").classList.add("running");
  $("#play svg").replaceWith(icon("Pause"));
  $("#play span").textContent = "暂停联动演示";
  drawUI();
}
function mode(m) {
  stopDemo();
  step = null;
  state.mode = m;
  if (!state.rpm && m !== "stop") state.rpm = 60;
  drawUI();
}
$$("[data-mode]").forEach((b) => (b.onclick = () => mode(b.dataset.mode)));
$("#step").onclick = () => {
  const goal = (step?.goal ?? state.crank) + 30;
  mode("stop");
  step = { from: state.crank, goal, elapsed: 0 };
};
$("#sync").onclick = () => {
  if (!bike) return;
  mode(state.mode);
  state.sync = !state.sync;
  if (state.sync) sync(state.rear && !state.fork ? "rear" : "fork");
  drawUI();
  change();
};
$("#play").onclick = toggleDemo;
const presets = {
  all: [185, 0, 202, 17, 6, 2145, 1245],
  fork: [610, 0, 421, 34, 11, 935, 775],
  rear: [-4, -34, 149, -13, 8, 705, 555],
  drive: [-210, -37, -33, -8, 8, 1020, 648],
};
let width = 0,
  height = 0;
function framing() {
  const mobile = width <= 620 && matchMedia("(max-width: 620px)").matches;
  const area = presets[view];
  const w = width - (mobile ? 0 : 54);
  const h = Math.max(175, height - (mobile ? 110 : height < 700 ? 166 : 206));
  const scale = Math.max(area[5] / w, area[6] / h);
  return { scale, x: (mobile ? 0 : 23) * scale, y: (mobile ? 7 : 3) * scale };
}
function resize() {
  width = stage.clientWidth;
  height = stage.clientHeight;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(width, height, false);
  const { scale, x, y } = framing();
  camera.left = (-width * scale) / 2 + x;
  camera.right = (width * scale) / 2 + x;
  camera.top = (height * scale) / 2 + y;
  camera.bottom = (-height * scale) / 2 + y;
  camera.updateProjectionMatrix();
  dirty = true;
}
function targetPoint(kind) {
  const v = V(...presets[kind].slice(0, 3));
  if (kind === "rear" && model.startsWith("stumpjumper")) v.set(40, -34, 231);
  if (kind === "rear" && model.startsWith("metav5")) v.set(55, -34, 228);
  if (kind === "rear" && model.startsWith("intense951")) v.set(41, -34, 202);
  if (kind !== "all" && bike) v.applyMatrix4(bike.root.matrixWorld);
  return v;
}
function shot(target, instant = false) {
  const before = camera.right - camera.left;
  view = target;
  const [, , , az, el] = presets[view],
    a = (az * Math.PI) / 180,
    e = (el * Math.PI) / 180;
  const aim = targetPoint(view),
    to = V(Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e))
      .multiplyScalar(4000)
      .add(aim);
  $$("#views button").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.view === view),
  );
  resize();
  if (instant || matchMedia("(prefers-reduced-motion:reduce)").matches) {
    orbit.target.copy(aim);
    camera.position.copy(to);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    orbit.update();
    animation = null;
  } else {
    const original = (camera.zoom * (camera.right - camera.left)) / before;
    animation = {
      from: camera.position.clone(),
      origin: orbit.target.clone(),
      to,
      aim,
      zoom: original,
      start: performance.now(),
    };
  }
  dirty = true;
}
function reset() {
  stopDemo();
  demoTime = 0;
  state = defaults();
  step = null;
  $("#play span").textContent = "播放联动演示";
  drawUI();
  change();
  shot("all", true);
}
$("#reset").onclick = reset;
$$("[data-view]").forEach((b) => (b.onclick = () => shot(b.dataset.view)));
$("#center").onclick = () => shot("all");
canvas.ondblclick = () => shot("all");
function zoom(k) {
  animation = null;
  camera.zoom = T.MathUtils.clamp(
    camera.zoom * k,
    orbit.minZoom,
    orbit.maxZoom,
  );
  camera.updateProjectionMatrix();
  dirty = true;
}
$("#zoomIn").onclick = () => zoom(1.24);
$("#zoomOut").onclick = () => zoom(1 / 1.24);
$("#pin").onclick = () => {
  if (view !== "all" || camera.zoom > 1.6) {
    shot("all");
    markers = true;
  } else markers = !markers;
  $("#pin").setAttribute("aria-pressed", markers);
  dirty = true;
};
function expand() {
  const on = document.body.classList.toggle("expanded");
  $("#full svg").replaceWith(icon(on ? "Minimize2" : "Maximize2"));
  $("#full").title = on ? "恢复视窗" : "放大视窗";
  $("#full").setAttribute("aria-label", $("#full").title);
  resize();
}
$("#full").onclick = expand;
$("#help").onclick = () => $("#guide").showModal();
window.addEventListener("keydown", (e) => {
  if ($("#guide").open) return;
  if (e.key === "Escape" && document.body.classList.contains("expanded"))
    expand();
  if (e.code === "Space" && !e.target.closest("button,a,input")) {
    e.preventDefault();
    toggleDemo();
  }
  if (e.target !== canvas) return;
  if (e.key === "+" || e.key === "=") zoom(1.2);
  if (e.key === "-") zoom(1 / 1.2);
  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    animation = null;
    const axis =
      e.key === "ArrowRight" || e.key === "ArrowLeft"
        ? V(0, 0, 1)
        : V(1, 0, 0).applyQuaternion(camera.quaternion);
    camera.position
      .sub(orbit.target)
      .applyAxisAngle(
        axis,
        ["ArrowRight", "ArrowUp"].includes(e.key) ? 0.15 : -0.15,
      )
      .add(orbit.target);
    orbit.update();
  }
});
orbit.addEventListener("change", () => (dirty = true));
orbit.addEventListener("start", () => (animation = null));
new ResizeObserver(resize).observe(stage);
const hotspotButtons = [...spots.children];
function project() {
  stage.classList.toggle("detail", view !== "all" || camera.zoom > 1.17);
  $("#pin").setAttribute(
    "aria-pressed",
    markers && view === "all" && camera.zoom <= 1.6,
  );
  spots.hidden =
    !bike || !markers || view !== "all" || !!animation || camera.zoom > 1.6;
  if (spots.hidden) return;
  const { Rear, Slider, Headset, Rocker } = bike.groups;
  const pts = [
    V(177, -66, -305)
      .applyMatrix4(Slider.matrixWorld)
      .lerp(V(102, -66, -145).applyMatrix4(Headset.matrixWorld), 0.5),
    V(0, -45, 0).applyMatrix4(Rocker.matrixWorld),
    V(0, -66, 0).applyMatrix4(Rear.matrixWorld),
  ];
  pts.forEach((p, i) => {
    p.project(camera);
    hotspotButtons[i].style.transform =
      "translate(-50%,-50%) translate(" +
      ((p.x + 1) * width) / 2 +
      "px," +
      ((1 - p.y) * height) / 2 +
      "px)";
  });
}
const compact = matchMedia("(max-width: 900px)");
function placeLinks() {
  if (compact.matches) $("#source").before($("#studyLinks"));
  else $("#caption").append($("#studyLinks"));
}
compact.addEventListener("change", placeLinks);
placeLinks();
let request = 0;
async function select(key) {
  const id = ++request;
  stopDemo();
  step = null;
  state = defaults();
  if (bike) scene.remove(bike.root);
  bike = null;
  dirty = true;
  const big = key === "enduro", slash = key.startsWith("slash");
  const idler = key.endsWith("-idler");
  const base = key.split("-")[0], nomad = base === "nomad", stumpy = base === "stumpjumper", meta = base === "metav5", intense = base === "intense951";
  $("#analysis").href = base + ".html";
  $("#studyLinks").hidden = !slash && !nomad && !stumpy && !meta && !intense;
  $("#variant").href = "#" + base + (idler ? "" : "-idler");
  $("#variant").textContent = idler ? "切回原车" : "试用小导轮";
  model = key;
  $$("[data-bike]").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.bike === base),
  );
  $("#title").textContent = intense ? (idler ? "951 TRAIL · IDLER" : "INTENSE 951 TRAIL") : meta ? (idler ? "META V5 · IDLER" : "META V5") : stumpy ? (idler ? "STUMPJUMPER · IDLER" : "STUMPJUMPER 15") : nomad ? (idler ? "NOMAD · IDLER" : "NOMAD 90") : idler ? "SLASH · IDLER" : slash ? "TREK SLASH" : big ? "S-WORKS ENDURO" : "SANDSTONE";
  $("#specs").innerHTML = intense
    ? "29″ / 29″ <b></b> JS 双短连杆 <b></b> 32T × 28T"
    : meta
    ? "29″ / 29″ <b></b> VCS 双短连杆 <b></b> 32T × 28T"
    : stumpy
    ? "29″ / 29″ <b></b> FSR 四连杆 <b></b> 32T × 28T"
    : nomad
    ? "29″ / 27.5″ <b></b> VPP 双短连杆 <b></b> 32T × 28T"
    : slash
    ? "29″ / 29″ <b></b> ABP 四连杆 <b></b> 30T × 28T"
    : big
    ? "29″ / 29″ <b></b> 六连杆悬挂 <b></b> 30T × 36T"
    : "29″ / 27.5″ <b></b> 单转点悬挂 <b></b> 30T × 28T";
  $("#source").href =
    "https://github.com/khakhasshi/" +
    (intense ? "Intense951" : meta ? "MetaV5" : stumpy ? "Stumpjumper" : nomad ? "Nomad" : slash ? "Slash" : big ? "Enduro" : "Sandstone") +
    "/releases/latest";
  setup(intense ? 150 : meta ? 160 : stumpy ? 150 : big || slash || nomad ? 170 : 135, intense ? 140 : meta ? 150 : stumpy ? 145 : slash ? 160 : big || nomad ? 170 : 100);
  drawUI();
  load.hidden = false;
  $("#load span").hidden = false;
  $("#load button").hidden = true;
  $("#load strong").textContent = "正在加载三维模型…";
  $("#controls").inert = true;
  try {
    const next = await (cache[key] ??= buildBike(key));
    if (id !== request) return;
    bike = next;
    scene.add(bike.root);
    markers = true;
    reset();
    load.hidden = true;
    $("#controls").inert = false;
  } catch (e) {
    delete cache[key];
    if (id === request) fail(e);
  }
}
$$("[data-bike]").forEach(
  (b) =>
    (b.onclick = () => {
      if (model === b.dataset.bike) return;
      history.replaceState(null, "", "#" + b.dataset.bike);
      select(b.dataset.bike);
    }),
);
let prev = 0;
document.addEventListener("visibilitychange", () => {
  prev = performance.now();
});
const pulse = (x, c, w) =>
  Math.abs(x - c) < w ? 0.5 + 0.5 * Math.cos(((x - c) / w) * Math.PI) : 0;
function frame(t) {
  const dt = Math.min(0.25, (t - prev) / 1000);
  prev = t;
  if (animation) {
    const a = animation,
      k = T.MathUtils.smootherstep(t - a.start, 0, 550);
    camera.position.lerpVectors(a.from, a.to, k);
    orbit.target.lerpVectors(a.origin, a.aim, k);
    camera.zoom = T.MathUtils.lerp(a.zoom, 1, k);
    camera.updateProjectionMatrix();
    dirty = true;
    if (k === 1) animation = null;
  }
  orbit.update();
  if (bike && (state.mode !== "stop" || step)) {
    if (demo) {
      demoTime = (demoTime + dt) % 10;
      const u = demoTime;
      state.fork =
        bike.data.fork *
        (0.87 * pulse(u, 2, 1.25) +
          0.2 * pulse(u, 3.55, 0.5) +
          0.83 * pulse(u, 7.15, 1.3));
      state.rear =
        bike.data.rear *
        (0.35 * pulse(u, 2.7, 1.35) +
          0.99 * pulse(u, 5, 1.35) +
          0.87 * pulse(u, 7.55, 1.3));
      state.turn =
        25 * pulse(u, 1.25, 1.22) -
        23 * pulse(u, 3.5, 1.02) +
        15 * pulse(u, 8.5, 1.43);
      drawUI();
    }
    if (step) {
      step.elapsed += dt;
      state.crank = T.MathUtils.lerp(
        step.from,
        step.goal,
        T.MathUtils.smoothstep(step.elapsed, 0, 0.3),
      );
      if (step.elapsed >= 0.3) step = null;
    } else if (state.mode === "pedal") state.crank += state.rpm * 6 * dt;
    else state.coast += (state.rpm * 6 * dt * bike.data.teeth[0]) / bike.data.teeth[1];
    change();
  }
  if (dirty) {
    renderer.render(scene, camera);
    project();
    dirty = false;
  }
  requestAnimationFrame(frame);
}
resize();
shot("all", true);
function fromHash() {
  const key = location.hash.slice(1);
  const next = ["sandstone", "slash", "slash-idler", "nomad", "nomad-idler", "stumpjumper", "stumpjumper-idler", "metav5", "metav5-idler", "intense951", "intense951-idler"].includes(key) ? key : "enduro";
  if (model !== next) select(next);
}
window.addEventListener("hashchange", fromHash);
fromHash();
requestAnimationFrame(frame);
