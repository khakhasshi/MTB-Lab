# MTB LAB · 山地车运动实验室

**[在线交互展示](https://khakhasshi.github.io/MTB-Lab/)** · [Enduro](https://khakhasshi.github.io/MTB-Lab/#enduro) · [Sandstone](https://khakhasshi.github.io/MTB-Lab/#sandstone) · [Trek Slash](https://khakhasshi.github.io/MTB-Lab/#slash) · [Nomad 90](https://khakhasshi.github.io/MTB-Lab/#nomad)

[Slash 导轮实验版](https://khakhasshi.github.io/MTB-Lab/#slash-idler) · [后轴与回击曲线](https://khakhasshi.github.io/MTB-Lab/slash.html)

[Nomad 90 导轮实验版](https://khakhasshi.github.io/MTB-Lab/#nomad-idler) · [Nomad 后轴与回击曲线](https://khakhasshi.github.io/MTB-Lab/nomad.html)

[Stumpjumper 15](https://khakhasshi.github.io/MTB-Lab/#stumpjumper) · [导轮版](https://khakhasshi.github.io/MTB-Lab/#stumpjumper-idler) · [轨迹与回击](https://khakhasshi.github.io/MTB-Lab/stumpjumper.html)

[COMMENCAL META V5](https://khakhasshi.github.io/MTB-Lab/#metav5) · [导轮版](https://khakhasshi.github.io/MTB-Lab/#metav5-idler) · [轨迹与回击](https://khakhasshi.github.io/MTB-Lab/metav5.html)

[INTENSE 951 Trail](https://khakhasshi.github.io/MTB-Lab/#intense951) · [导轮版](https://khakhasshi.github.io/MTB-Lab/#intense951-idler) · [轨迹与回击](https://khakhasshi.github.io/MTB-Lab/intense951.html)

拖动旋转模型、滚轮缩放、右键平移。手机上可双指缩放和平移。点击车身的橙色标记进入前叉、后悬挂和传动特写。按空格或点击「播放联动演示」查看完整运动。

| 车型与 Blender 源文件 | 前叉行程 | 后轮上移 | 后胆压缩 | 齿比 | 链节 |
| --- | ---: | ---: | ---: | --- | ---: |
| [S-Works Enduro](https://github.com/khakhasshi/Enduro/tree/v1.0.0) | 170 mm | 170 mm | 60 mm | 30T / 36T | 120 |
| [Sandstone 原版](https://github.com/khakhasshi/Sandstone/tree/v1.0.0) | 135 mm | 100 mm | 32.04 mm | 30T / 28T | 126 |
| [Trek Slash](https://github.com/khakhasshi/Slash/tree/v1.0.0) | 170 mm | 160 mm | 62.5 mm | 30T / 28T | 122 |
| [Santa Cruz Nomad 90](https://github.com/khakhasshi/Nomad/tree/v1.0.1) | 170 mm | 170 mm | 65 mm | 32T / 28T | 124（导轮版 126） |
| [Specialized Stumpjumper 15](https://github.com/khakhasshi/Stumpjumper/tree/v1.0.0) | 150 mm | 145 mm | 55 mm | 32T / 28T | 122（导轮版 124） |
| [COMMENCAL META V5](https://github.com/khakhasshi/MetaV5/tree/v1.0.0) | 160 mm | 150 mm | 55 mm | 32T / 28T | 124 |
| [INTENSE 951 Trail](https://github.com/khakhasshi/Intense951/tree/v1.0.0) | 150 mm | 140 mm | 50 mm | 32T / 28T | 124 |

- 可独立调整前后行程，或用「联动」按相同比例压缩。前叉内管与叉肩固定，外管和前轮同步滑动。
- 转向范围 ±35°。选择踩踏、滑行或静止，调节踏频，也可以每次步进 30° 查看链条啮合。
- 车轮在原地滚动，悬挂按几何关系运动。后轮行程沿车架竖直方向测量，后胆压缩由连杆位置计算。照片重建数据只用于演示，未验证实际载荷、阻尼和制造安全。

## Run locally

An interactive Three.js viewer for seven independent Blender reconstructions. Use a current WebGL 2 browser. All decoded models and dependencies stay local to the page. No Blender installation is required for viewing.

```sh
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory dist
```

Open [localhost](http://localhost:8080). GitHub Actions runs the same tests on main and publishes the built site to Pages. Models load on demand. The production bundle uses no third-party CDN.

## Export and validation

To regenerate the packaged geometry, place the Enduro, Slash, Stumpjumper, MetaV5, Intense951 and Sandstone v1.0.0, plus Nomad v1.0.1 repositories next to this repository. Set BLENDER to the Blender 5.2 executable if it is not on PATH. Copy Intense951/Intense951.html to public/intense951.html. Copy MetaV5/MetaV5.html to public/metav5.html. Copy Stumpjumper/Stumpjumper.html to public/stumpjumper.html. Copy Slash/Slash.html and Nomad/Nomad.html to public/slash.html and public/nomad.html respectively when updating the comparison. Run `npm run export` and then repeat the test and build commands. The original scenes are read-only inputs.

The exporter evaluates Blender meshes in joint-local coordinates, samples the rear linkage at 1 mm intervals and stores cable paths and sprocket tangent data. The packer simplifies surfaces, quantizes positions to 1/32 mm, then applies meshoptimizer and gzip compression. The viewer interpolates linkage data, solves steering and chassis pitch, and positions individual chain links around the changing drivetrain path.

Tests compare all rigid transforms against Blender reference poses at combined steering, pedal, coasting and travel inputs. A separate sweep checks chain pitch every 0.25 mm of rear travel. Mesh simplification and cable interpolation make the display an approximation.

## Credits

© khakhasshi. [GPL-3.0-or-later](LICENSE) for original code. The original model data and its simplified derivatives are available under [CC BY 4.0](LICENSE-ART). See [credits and dependency licenses](public/credits.txt). No manufacturer affiliation. Third-party marks are excluded.
