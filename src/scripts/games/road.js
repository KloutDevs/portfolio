import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Roadside world for the ride: textures are painted here, vegetation is instanced, nothing is downloaded.
let roadCache;
export function roadWorld(R) { if (!roadCache) { const t = performance.now(); roadCache = buildRoadWorld(R); roadCache.buildMs = Math.round(performance.now() - t); } return roadCache; }
function buildRoadWorld(R) {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, range = (a, b) => a + rnd() * (b - a);
  const HORIZON = 0xe8c6a2, SEG = 120;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const texture = (c, repeat) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; };
  // tileable value noise
  const lattice = Array.from({ length: 4096 }, rnd);
  const noise = (x, y, period) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), at = (i, j) => lattice[((((i % period) + period) % period) * 61 + (((j % period) + period) % period) * 17) % 4096];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; };
  function paint(w, h, colorAt) { const [c, g] = canvas(w, h), img = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const [r, gr, b, a = 255] = colorAt(x / w, y / h); img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = a; } g.putImageData(img, 0, 0); return [c, g]; }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));

  // ---- sky: gradient, sun and clouds, also used for reflections
  const [skyCanvas, sg] = paint(1024, 512, (u, v) => {
    if (v > .5) return mix([232, 198, 162], [120, 88, 62], (v - .5) * 6);
    const e = 1 - v * 2; // 0 at the horizon, 1 at the zenith
    let col = e < .18 ? mix([236, 196, 156], [190, 205, 222], e / .18) : mix([190, 205, 222], [72, 118, 180], (e - .18) / .6);
    let n = 0, amp = .55, f = 8; for (let o = 0; o < 5; o++) { n += amp * noise(u * f, v * f * 4, f); amp *= .52; f *= 2; }
    const cloud = Math.max(0, Math.min(1, (n - .52) * 4)) * Math.min(1, e * 7);
    col = mix(col, mix([255, 236, 214], [186, 178, 196], (n - .62) * 4), cloud * .9);
    const dx = Math.min(Math.abs(u - .14), 1 - Math.abs(u - .14)) * 2, dy = v - .41, d = Math.hypot(dx * 3.14, dy * 3.14);
    return mix(col, [255, 240, 205], Math.exp(-d * d * 26) * .9 + Math.exp(-d * d * 900));
  });
  const sky = texture(skyCanvas); sky.mapping = THREE.EquirectangularReflectionMapping;
  const environment = new THREE.PMREMGenerator(R).fromEquirectangular(sky).texture;

  const root = new THREE.Group();
  // ---- ground: asphalt 13 m by 28 m, shoulders and dry grass
  const WIDE = 13, LONG = 28;
  const [roadCanvas, rg] = paint(1024, 2048, (u, v) => {
    const m = (u - .5) * WIDE;
    let l = 62 + (lattice[(u * 1024 * 7919 + v * 2048 * 104729 | 0) % 4096] - .5) * 34 + (noise(u * 24, v * 48, 24) - .5) * 16 + (noise(u * 6, v * 12, 6) - .5) * 12;
    for (const lane of [-4.5, -1.5, 1.5, 4.5]) { l -= 9 * Math.exp(-((Math.abs(m - lane) - .75) ** 2) * 9); l -= 7 * Math.exp(-((m - lane) ** 2) * 30) * noise(u * 40, v * 20, 40); }
    return [l, l + 1, l + 5];
  });
  rg.strokeStyle = '#1d1e22aa';
  for (let i = 0; i < 26; i++) { let x = range(40, 980), y = range(0, 2000); rg.lineWidth = range(1, 2.5); rg.beginPath(); rg.moveTo(x, y); for (let k = 0; k < 9; k++) rg.lineTo(x += range(-22, 22), y += range(-6, 30)); rg.stroke(); }
  for (let i = 0; i < 5; i++) { rg.fillStyle = '#26272c66'; rg.fillRect(range(60, 800), range(0, 1800), range(70, 170), range(90, 240)); }
  const line = (m, color, dashed) => { const x = (m / WIDE + .5) * 1024; for (let y = 0; y < 2048; y += dashed ? 512 : 2048) { rg.fillStyle = color; rg.fillRect(x - 6, y, 12, dashed ? 220 : 2048); } };
  line(-6.05, '#d9a92e'); line(6.05, '#dedbd0'); for (const m of [-3, 0, 3]) line(m, '#d6d3c8', true);
  for (let i = 0; i < 9000; i++) { rg.fillStyle = `rgba(40,41,46,${range(.2, .7)})`; rg.fillRect(range(0, 1024), range(0, 2048), 2, 2); } // worn paint
  const [gravel] = paint(128, 256, (u, v) => { const s = lattice[(u * 128 * 131 + v * 256 * 7907 | 0) % 4096]; return mix([96, 80, 66], [176, 158, 132], s * s + noise(u * 4, v * 8, 4) * .3); });
  const [grass] = paint(512, 512, (u, v) => { const big = noise(u * 5, v * 5, 5), fine = noise(u * 90, v * 90, 90); let c = mix([132, 104, 62], [74, 108, 40], (big - .25) * 3); c = mix(c, [150, 146, 70], (noise(u * 13, v * 13, 13) - .6) * 3); return c.map(x => x * (.72 + fine * .55)); });
  const scrolling = [];
  function plane(w, x, y, map, meters, rough, length = 820) {
    map.repeat.y = length / meters;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, length), new THREE.MeshStandardMaterial({ map, roughness: rough, envMapIntensity: .35 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, 220 - length / 2); m.receiveShadow = true; root.add(m); scrolling.push([map, meters]); return m;
  }
  plane(WIDE, 0, 0, texture(roadCanvas, [1, 1]), LONG, .82);
  for (const s of [-1, 1]) { plane(1.9, s * 7.45, -.005, texture(gravel, [1, 1]), 4, 1); plane(200, s * 108.4, -.02, texture(grass, [12, 1]), 16, 1); }

  // ---- foliage art
  const [leafCanvas, lg] = canvas(256, 256);
  for (let i = 0; i < 420; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * 112; lg.save(); lg.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); lg.rotate(rnd() * 7); lg.fillStyle = `hsl(${range(72, 108)},${range(38, 60)}%,${range(16, 38)}%)`; lg.beginPath(); lg.ellipse(0, 0, range(9, 15), range(4, 7), 0, 0, 7); lg.fill(); lg.restore(); }
  const [frondCanvas, fg] = canvas(512, 160);
  fg.strokeStyle = '#8a8a3a'; fg.lineWidth = 7; fg.beginPath(); fg.moveTo(0, 80); fg.lineTo(500, 80); fg.stroke();
  for (let x = 14; x < 500; x += 9) for (const s of [-1, 1]) { const len = 76 * Math.sin(Math.PI * (x / 540) * .92 + .18); fg.strokeStyle = `hsl(${range(80, 105)},${range(45, 62)}%,${range(20, 36)}%)`; fg.lineWidth = 6; fg.beginPath(); fg.moveTo(x, 80); fg.quadraticCurveTo(x + 26, 80 + s * len * .5, x + 52, 80 + s * len); fg.stroke(); }
  const [tuftCanvas, tg] = canvas(128, 128);
  for (let i = 0; i < 44; i++) { const x = range(30, 98); tg.strokeStyle = `hsl(${range(66, 105)},${range(34, 55)}%,${range(24, 44)}%)`; tg.lineWidth = range(2, 3.5); tg.beginPath(); tg.moveTo(x, 128); tg.quadraticCurveTo(x + range(-8, 8), 80, x + range(-24, 24), range(8, 70)); tg.stroke(); }
  const [barkCanvas] = paint(64, 256, (u, v) => { const ring = (v * 22 % 1) < .14 ? .7 : 1; return mix([92, 68, 48], [150, 122, 92], noise(u * 8, v * 40, 8)).map(c => c * ring); });
  const [blobCanvas, bg] = canvas(128, 128); const grad = bg.createRadialGradient(64, 64, 4, 64, 64, 62); grad.addColorStop(0, 'rgba(20,14,8,.55)'); grad.addColorStop(1, 'rgba(20,14,8,0)'); bg.fillStyle = grad; bg.fillRect(0, 0, 128, 128);
  // cut-out foliage keeps its own normals on both sides, so crowns are lit as a volume
  const foliage = map => { const m = new THREE.MeshLambertMaterial({ map: texture(map), alphaTest: .45, side: THREE.DoubleSide }); m.onBeforeCompile = s => s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); return m; };
  function cards(count, size, radius, centre) {
    const parts = [];
    for (let i = 0; i < count; i++) {
      const g = new THREE.PlaneGeometry(size, size), dir = new THREE.Vector3(range(-1, 1), range(-1, 1), range(-1, 1)).normalize(), p = dir.clone().multiply(radius).multiplyScalar(Math.cbrt(rnd())).add(centre);
      g.rotateX(range(-1.3, 1.3)); g.rotateY(range(0, 7)); g.translate(p.x, p.y, p.z);
      const n = g.attributes.normal, out = p.clone().sub(centre).normalize().add(new THREE.Vector3(0, .5, 0)).normalize(); for (let k = 0; k < n.count; k++) n.setXYZ(k, out.x, out.y, out.z);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const trunk = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => V(...p))), 8, r, 7);
  const bark = new THREE.MeshLambertMaterial({ map: texture(barkCanvas) });
  // palm: curved trunk and drooping fronds
  const fronds = [];
  for (let k = 0; k < 11; k++) {
    const g = new THREE.PlaneGeometry(1, 1, 10, 2), p = g.attributes.position, len = range(2.6, 3.4), droop = range(2, 3.4), a = k / 11 * Math.PI * 2 + range(-.2, .2);
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) + .5, side = p.getY(i), x = len * t; p.setXYZ(i, x, 1.5 * t - droop * t * t - Math.abs(side) * .55, side * 1.5); }
    g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * .4, 1, n.getZ(i) * .4);
    g.rotateY(a); g.translate(.75, 5.1, 0); fronds.push(g);
  }
  const palm = [[trunk([[0, -.2, 0], [.12, 1.8, 0], [.4, 3.6, 0], [.75, 5.1, 0]], .17), bark], [mergeGeometries(fronds), foliage(frondCanvas)]];
  const leaves = foliage(leafCanvas);
  const tree = [[mergeGeometries([trunk([[0, -.2, 0], [.1, 1.2, 0], [0, 2.6, .1]], .24), trunk([[.05, 1.5, 0], [.8, 2.6, .2], [1.3, 3.4, .3]], .1), trunk([[.05, 1.7, 0], [-.7, 2.8, -.3], [-1.2, 3.5, -.4]], .1)]), bark], [cards(95, 1.25, V(2.3, 1.5, 2.3), V(0, 3.9, 0)), leaves]];
  const bush = [[cards(22, .75, V(.8, .5, .8), V(0, .5, 0)), leaves]];
  const tuft = [[mergeGeometries([0, 1.05, 2.1].map(a => { const g = new THREE.PlaneGeometry(.6, .46); g.translate(0, .21, 0); g.rotateY(a); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; })), foliage(tuftCanvas)]];
  const stone = new THREE.IcosahedronGeometry(.45, 1); { const p = stone.attributes.position; for (let i = 0; i < p.count; i++) { const k = .7 + noise(p.getX(i) * 4 + 9, p.getZ(i) * 4 + p.getY(i) * 3 + 9, 64) * .7; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .6, p.getZ(i) * k); } stone.computeVertexNormals(); }
  const rock = [[stone, new THREE.MeshLambertMaterial({ color: 0x8a7f74 })]];
  const blob = [[new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture(blobCanvas), transparent: true, depthWrite: false })]];
  const metal = new THREE.MeshStandardMaterial({ color: 0xaeb4bc, roughness: .4, metalness: .85 }), wood = new THREE.MeshLambertMaterial({ color: 0x5a4736 });
  const post = [[new THREE.BoxGeometry(.12, .85, .12).translate(0, .42, 0), metal]];
  const marker = [[new THREE.BoxGeometry(.1, .7, .06).translate(0, .35, 0), new THREE.MeshLambertMaterial({ color: 0xf2f0e8 })], [new THREE.BoxGeometry(.11, .14, .07).translate(0, .58, 0), new THREE.MeshBasicMaterial({ color: 0xff8a1f })]];
  const pole = [[mergeGeometries([new THREE.CylinderGeometry(.11, .16, 8, 8).translate(0, 4, 0), new THREE.BoxGeometry(1.7, .12, .12).translate(0, 7.6, 0)]), wood]];

  function instanced(group, kind, places, tint) {
    const o = new THREE.Object3D(), color = new THREE.Color();
    for (const [geometry, material] of kind) {
      const mesh = new THREE.InstancedMesh(geometry, material, places.length);
      places.forEach(([x, y, z, s, r, sx = 1], i) => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.set(s * sx, s, s * sx); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); if (tint) mesh.setColorAt(i, color.setHSL(.2, .12, range(.72, 1))); });
      group.add(mesh);
    }
  }
  function scatter(n, near, far, size, bias = 1) { return Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1; return [s * (near + (far - near) * rnd() ** bias), 0, range(-100, 20), range(...size), range(0, 7)]; }); }
  const signs = ['Managua 12 km', 'Masaya 28 km', 'Granada 45 km'];
  const segments = signs.map((label, n) => {
    const g = new THREE.Group(); g.position.z = -n * SEG;
    const palms = scatter(12, 10, 26, [.85, 1.35], 1.6), trees = scatter(34, 12.5, 60, [.75, 1.5]), bushes = scatter(80, 9.2, 40, [.6, 1.4]), rocks = scatter(22, 9, 34, [.4, 1.5]);
    instanced(g, palm, palms); instanced(g, tree, trees, true); instanced(g, bush, bushes, true); instanced(g, rock, rocks);
    instanced(g, tuft, scatter(850, 8.4, 30, [.5, 1.35], 1.8), true);
    instanced(g, blob, [...trees.map(([x, , z, s]) => [x + 1.2 * s, .03, z, 6 * s, 0]), ...palms.map(([x, , z, s]) => [x + 2 * s, .03, z, 3.6 * s, 0]), ...bushes.map(([x, , z, s]) => [x + .3, .025, z, 2.2 * s, 0])]);
    instanced(g, marker, Array.from({ length: 48 }, (_, i) => [(i % 2 ? 1 : -1) * 7.9, 0, 20 - Math.floor(i / 2) * 5, 1, 0]));
    for (const x of [-9.2, 9.2]) { const column = new THREE.Mesh(new THREE.BoxGeometry(.35, 7, .35), metal); column.position.set(x, 3.5, -15); g.add(column); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(18.8, .45, .3), metal); beam.position.set(0, 6.8, -15); g.add(beam);
    instanced(g, post, Array.from({ length: 40 }, (_, i) => [(i % 2 ? 1 : -1) * 8.55, 0, 20 - Math.floor(i / 2) * 6, 1, 0]));
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(.09, .3, SEG), metal); rail.position.set(s * 8.47, .72, -40); g.add(rail); }
    instanced(g, pole, [0, 1, 2, 3].map(i => [13, 0, 20 - i * 30, 1, 0]));
    const wires = []; for (let i = 0; i < 4; i++) for (const off of [-.7, .7]) for (let k = 0; k < 8; k++) { const at = t => [13 + off, 7.65 - Math.sin(t * Math.PI) * .45, 20 - (i + t) * 30]; wires.push(...at(k / 8), ...at((k + 1) / 8)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), new THREE.LineBasicMaterial({ color: 0x241d18 })));
    const [sc, c] = canvas(512, 192); c.fillStyle = '#1c6b45'; c.fillRect(0, 0, 512, 192); c.strokeStyle = '#f4f2ea'; c.lineWidth = 8; c.strokeRect(12, 12, 488, 168); c.fillStyle = '#f4f2ea'; c.font = '600 58px Sora, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 256, 98);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.42), new THREE.MeshLambertMaterial({ map: texture(sc) })); board.position.set(10.6, 3.1, -70); board.rotation.y = -.12; g.add(board);
    const overhead = board.clone(); overhead.position.set(n % 2 ? -3 : 3, 6.75, -14.8); overhead.rotation.y = 0; g.add(overhead);
    for (const x of [9.2, 12]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 6), metal); leg.position.set(x, 1.2, -70.1); g.add(leg); }
    root.add(g); return g;
  });

  // ---- far away: lake, two ranges and a volcano (they never move)
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(240, 170), new THREE.MeshStandardMaterial({ color: 0x6f9bb5, roughness: .12, metalness: .75 })); lake.rotation.x = -Math.PI / 2; lake.position.set(-168, .05, -205); root.add(lake);
  const haze = new THREE.Color(HORIZON), land = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  function colored(geometry, low, high, top, fade) {
    const p = geometry.attributes.position, colors = [], a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const h = Math.max(0, p.getY(i) / top); c.copy(a).lerp(b, h).multiplyScalar(.82 + noise(p.getX(i) * .11 + 50, p.getY(i) * .2 + p.getZ(i) * .11 + 50, 512) * .36).lerp(haze, Math.max(fade, .85 - h * 4)); colors.push(c.r, c.g, c.b); }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals(); return geometry;
  }
  for (const [z, height, low, high, fade, phase] of [[-330, 30, 0x1f4a26, 0x3f7a35, .14, 3], [-390, 58, 0x35566a, 0x56788c, .42, 17]]) {
    const g = new THREE.PlaneGeometry(1300, 1, 260, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = p.getY(i) + .5, ridge = height * (.25 + noise(x * .012 + phase, 1, 512) * .8 + noise(x * .05 + phase, 2, 512) * .22); p.setXYZ(i, x, t * ridge - 1, (t * -24) + noise(x * .08, t * 6 + phase, 512) * 14 * t); }
    const m = new THREE.Mesh(colored(g, low, high, height * 1.1, fade), land); m.position.z = z; root.add(m);
  }
  { const g = new THREE.CylinderGeometry(9, 88, 86, 72, 18, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 43, z = p.getZ(i), t = y / 86, a = Math.atan2(z, x), k = 1 - .24 * Math.sin(t * Math.PI) + (noise(a * 7 + 20, t * 5, 512) - .5) * .28; p.setXYZ(i, x * k, y + (t > .98 ? noise(a * 5 + 30, 1, 512) * 5 : 0), z * k); }
    const volcano = new THREE.Mesh(colored(g, 0x2f5a30, 0x6a5058, 86, .22), land); volcano.position.set(95, -2, -365); root.add(volcano);
    const [smoke, s] = canvas(128, 128); const sm = s.createRadialGradient(64, 64, 6, 64, 64, 62); sm.addColorStop(0, 'rgba(236,228,224,.85)'); sm.addColorStop(1, 'rgba(236,228,224,0)'); s.fillStyle = sm; s.fillRect(0, 0, 128, 128);
    const puff = new THREE.SpriteMaterial({ map: texture(smoke), fog: false, depthWrite: false });
    for (let i = 0; i < 6; i++) { const q = new THREE.Sprite(puff); q.position.set(95 + i * 7, 88 + i * 6, -365); q.scale.setScalar(16 + i * 6); root.add(q); }
  }
  return {
    root, sky, environment, horizon: HORIZON,
    scroll(d) {
      for (const [map, meters] of scrolling) map.offset.y = (map.offset.y + d / meters) % 1;
      for (const g of segments) { g.position.z += d; if (g.position.z >= SEG) g.position.z -= SEG * segments.length; }
    }
  };
}
// one mesh per material: a car becomes a handful of draw calls instead of twenty
export function bake(model) {
  const group = new THREE.Group(), byMaterial = new Map(); model.position.set(0, 0, 0); model.updateMatrixWorld(true);
  model.traverse(m => { if (!m.isMesh) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name); g.applyMatrix4(m.matrixWorld); (byMaterial.get(m.material) || byMaterial.set(m.material, []).get(m.material)).push(g); });
  for (const [material, parts] of byMaterial) { const m = new THREE.Mesh(mergeGeometries(parts), material); m.castShadow = true; group.add(m); }
  return group;
}
