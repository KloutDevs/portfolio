import * as THREE from 'three';

const SHORE = -27, HAZE = 0xcfe3ec;
const HOURS = {
  day: {
    haze: HAZE, fog: [70, 420], environmentStrength: .5, sun: { color: 0xfff0d2, strength: 3.1, from: [-11, 19, 11] }, fill: { sky: 0xd9efff, ground: 0xd8b684, strength: .95 }, land: 0xffffff, smoke: 0xffffff, lamp: 0, arc: 0x0b3f8a,
    sea: { tone: [1, 1, 1], reflection: [.42, .66, .84], glint: [1.4, 1.3, 1.09], from: [.35, .55, -.75] },
    sky: { low: [214, 231, 238], mid: [142, 197, 232], high: [38, 108, 186], below: [[207, 227, 236], [214, 190, 150]], cloud: [[255, 253, 248], [196, 208, 222]], orb: { u: .62, v: .2, color: [255, 250, 232], spread: 14, glow: .75, size: 500 }, stars: 0 }
  },
  sunset: {
    haze: 0xf0b48c, fog: [60, 380], environmentStrength: .55, sun: { color: 0xffb478, strength: 3, from: [-10, 8.5, -15] }, fill: { sky: 0xffc9b4, ground: 0xb98a78, strength: .95 }, land: 0xd98a78, smoke: 0xffc2a0, lamp: .5, arc: 0x17306e,
    sea: { tone: [.82, .62, .66], reflection: [.98, .56, .4], glint: [2.2, 1.35, .7], from: [-.1, .13, -1] },
    sky: { low: [255, 190, 122], mid: [238, 134, 112], high: [70, 78, 148], below: [[250, 184, 132], [196, 140, 112]], cloud: [[255, 206, 160], [158, 98, 124]], orb: { u: .235, v: .462, color: [255, 240, 200], spread: 7, glow: .7, size: 900 }, stars: 0 }
  },
  night: {
    haze: 0x18233f, fog: [30, 230], environmentStrength: .5, sun: { color: 0xe9efff, strength: 2.5, from: [-10, 15, 9] }, fill: { sky: 0xa9b8e6, ground: 0x7d7480, strength: 1.35 }, land: 0x1c2742, smoke: 0x3a4668, lamp: 6, arc: 0xbfe0ff,
    sea: { tone: [.1, .15, .26], reflection: [.07, .11, .22], glint: [.8, .9, 1.15], from: [-.32, .4, -1] },
    sky: { low: [34, 48, 88], mid: [15, 24, 56], high: [5, 9, 27], below: [[24, 35, 63], [18, 22, 40]], cloud: [[52, 66, 104], [22, 29, 56]], orb: { u: .2, v: .37, color: [236, 240, 255], spread: 60, glow: .3, size: 2600 }, stars: 1 }
  }
};
let cached;
export function beachWorld(renderer, models) { return (cached ??= buildBeach(renderer, models)); }

function buildBeach(renderer, models) {
  let seed = 29;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647, range = (a, b) => a + next() * (b - a);
  const lattice = Float32Array.from({ length: 4096 }, next);
  const wrap = (value, period) => ((value % period) + period) % period;
  function noise(x, y, period = 64) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (i, j) => lattice[(wrap(i, period) * 61 + wrap(j, period) * 17) % 4096];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  }
  const mix = (a, b, t) => { const k = Math.max(0, Math.min(1, t)); return a.map((value, i) => value + (b[i] - value) * k); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  function paint(w, h, colorAt) {
    const [c, g] = canvas(w, h), image = g.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const [r, gr, b, a = 255] = colorAt(x / w, y / h, x, y); image.data[i] = r; image.data[i + 1] = gr; image.data[i + 2] = b; image.data[i + 3] = a; }
    g.putImageData(image, 0, 0);
    return c;
  }
  const texture = (c, color = true) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const root = new THREE.Group();

  function makeSky(tones) {
    const { low, mid, high, below, cloud: [bright, dim], orb, stars } = tones;
    const map = texture(paint(1024, 512, (u, v, x, y) => {
      if (v > .5) return mix(below[0], below[1], (v - .5) * 9);
      const height = 1 - v * 2;
      let color = height < .22 ? mix(low, mid, height / .22) : mix(mid, high, (height - .22) / .6);
      if (stars && height > .06) { const spark = lattice[(x * 53 + y * 1291) % 4096]; if (spark > .9988) color = mix(color, [226, 234, 255], (spark - .9988) * 700 * Math.min(1, height * 3)); }
      let cloud = 0, amplitude = .55, frequency = 8;
      for (let octave = 0; octave < 5; octave++) { cloud += amplitude * noise(u * frequency, v * frequency * 3.4 + 7, frequency); amplitude *= .52; frequency *= 2; }
      const cover = Math.max(0, Math.min(1, (cloud - .57) * 5)) * Math.min(1, height * 6) * Math.min(1, (1 - height) * 2.4);
      color = mix(color, mix(bright, dim, (cloud - .68) * 4), cover * .92);
      const across = Math.abs(u - orb.u) * 6.28 * Math.cos((v - .5) * 3.14), up = (v - orb.v) * 3.14, distance = Math.hypot(across, up);
      return mix(color, orb.color, Math.exp(-distance * distance * orb.spread) * orb.glow + Math.exp(-distance * distance * orb.size));
    }));
    map.mapping = THREE.EquirectangularReflectionMapping;
    return map;
  }

  const shoreAt = x => SHORE + Math.sin(x * .06) * 2.2 + Math.sin(x * .021 + 1) * 3;
  function groundHeight(x, z) {
    const outside = Math.max(0, Math.max(Math.abs(x) - 6.6, Math.abs(z) - 10.5)), blend = Math.min(1, outside / 5);
    const dunes = (noise(x * .13 + 40, z * .13 + 40) - .45) * .55 + (noise(x * .5 + 20, z * .5 + 20) - .5) * .12;
    const back = Math.max(0, z - 15) * .05 + Math.max(0, Math.abs(x) - 24) * .035;
    const toSea = Math.max(0, shoreAt(x) + 9 - z);
    return dunes * blend + back - toSea * .055;
  }
  function makeSand() {
    const size = 512, heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, bend = noise(u * 5, v * 5, 5) * 3;
      heights[y * size + x] = noise(u * 9, v * 9, 9) * 1.5 + noise(u * 26, v * 26, 26) * .7 + Math.sin((v * 14 + bend) * 6.283) * .1 + noise(u * 128, v * 128, 128) * .16;
    }
    for (let k = 0; k < 95; k++) {
      const cx = next() * size, cy = next() * size, turn = next() * 6.28, long = range(9, 14), wide = long * .45, cos = Math.cos(turn), sin = Math.sin(turn);
      for (let dy = -22; dy <= 22; dy++) for (let dx = -22; dx <= 22; dx++) {
        const a = (dx * cos + dy * sin) / long, b = (dy * cos - dx * sin) / wide, d = a * a + b * b;
        if (d < 2.6) heights[wrap(Math.round(cy) + dy, size) * size + wrap(Math.round(cx) + dx, size)] += d < 1 ? -.75 * (1 - d * d) : .28 * Math.sin((d - 1) / 1.6 * Math.PI);
      }
    }
    const height = (x, y) => heights[wrap(y, size) * size + wrap(x, size)];
    const color = texture(paint(size, size, (u, v, x, y) => {
      const grain = lattice[(x * 131 + y * 7907) % 4096], shade = .84 + (height(x, y) - 1.1) * .085 + (grain - .5) * .11;
      const speck = lattice[(x * 7 + y * 3571) % 4096] > .996 ? .72 : 1;
      return [238 * shade * speck, 212 * shade * speck, 168 * shade * speck];
    }));
    const normal = texture(paint(size, size, (u, v, x, y) => [128 + (height(x - 1, y) - height(x + 1, y)) * 105, 128 + (height(x, y + 1) - height(x, y - 1)) * 105, 255]), false);
    for (const map of [color, normal]) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / 4.2, 1 / 4.2); }
    const geometry = new THREE.PlaneGeometry(190, 130, 190, 130).rotateX(-Math.PI / 2), position = geometry.attributes.position, uv = geometry.attributes.uv, colors = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i) + 24;
      position.setXYZ(i, x, groundHeight(x, z), z); uv.setXY(i, x, -z);
      const wet = Math.max(0, Math.min(1, (shoreAt(x) + 4.5 - z) / 3)), far = .93 + noise(x * .09 + 9, z * .09 + 9) * .14;
      colors.push(far * (1 - wet * .42), far * (1 - wet * .4), far * (1 - wet * .34));
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals();
    const sand = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: color, normalMap: normal, normalScale: new THREE.Vector2(.75, .75), vertexColors: true, roughness: .97, envMapIntensity: .55 }));
    sand.receiveShadow = true;
    root.add(sand);
  }

  const time = { value: 0 };
  const seaLight = { haze: { value: new THREE.Color() }, sunDirection: { value: new THREE.Vector3() }, tone: { value: new THREE.Vector3() }, reflection: { value: new THREE.Vector3() }, glintColor: { value: new THREE.Vector3() } };
  function makeSea() {
    const ripple = texture(paint(256, 256, (u, v) => { let h = 0, a = .5, f = 6; for (let o = 0; o < 4; o++) { h += a * noise(u * f, v * f, f); a *= .55; f *= 2; } return [h * 255, noise(u * 20, v * 20, 20) * 255, noise(u * 7 + 3, v * 7, 7) * 255]; }), false);
    ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
    const material = new THREE.ShaderMaterial({
      uniforms: { time, ripple: { value: ripple }, ...seaLight }, transparent: true,
      vertexShader: `uniform float time; varying vec3 spot; void main(){ vec3 p=position; float open=smoothstep(-30.,-70.,p.z); p.y+=sin(p.x*.16+time*.9)*.07*open+sin(p.z*.35+time*1.5)*.1*smoothstep(-26.,-36.,p.z); spot=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float time; uniform sampler2D ripple; uniform vec3 haze, sunDirection, tone, reflection, glintColor; varying vec3 spot;
        float shoreAt(float x){ return ${SHORE.toFixed(1)}+sin(x*.06)*2.2+sin(x*.021+1.)*3.; }
        void main(){
          vec2 q=spot.xz; float away=length(spot-cameraPosition), calm=1.-smoothstep(30.,260.,away);
          vec2 a=q*.045+vec2(time*.012,time*.02), b=q*.13-vec2(time*.03,-time*.016); float e=.012;
          float h=texture2D(ripple,a).r*1.6+texture2D(ripple,b).r*.7;
          float hx=texture2D(ripple,a+vec2(e,0.)).r*1.6+texture2D(ripple,b+vec2(e,0.)).r*.7, hz=texture2D(ripple,a+vec2(0.,e)).r*1.6+texture2D(ripple,b+vec2(0.,e)).r*.7;
          vec3 n=normalize(vec3((h-hx)*(1.2+calm*2.6),1.,(h-hz)*(1.2+calm*2.6)));
          vec3 v=normalize(cameraPosition-spot); float fresnel=.03+.8*pow(1.-max(dot(n,v),0.),4.);
          float swash=sin(time*.55+q.x*.05)*1.1+sin(time*.31)*.6, depth=shoreAt(q.x)+swash+2.4-q.y;
          vec3 deep=vec3(.008,.13,.27), mid=vec3(.02,.36,.45), pale=vec3(.24,.62,.6);
          vec3 color=mix(pale,mid,smoothstep(0.,9.,depth)); color=mix(color,deep,smoothstep(8.,70.,depth+h*10.));
          color=mix(color*tone,reflection,clamp(fresnel,0.,.75));
          float glint=pow(max(dot(reflect(-v,n),sunDirection),0.),140.); color+=glintColor*glint;
          float lace=texture2D(ripple,q*.22+vec2(time*.01,0.)).g, sets=sin(depth*.42-time*.75+texture2D(ripple,q*.02).r*5.);
          float foam=smoothstep(1.5,.0,depth-lace*1.3)+smoothstep(.93,1.,sets+lace*.12-.05)*smoothstep(24.,5.,depth)*smoothstep(.28,.62,lace);
          color=mix(color,vec3(.95,.98,.98)*(tone*.8+.2),clamp(foam,0.,.92));
          color=mix(color,haze,smoothstep(150.,520.,away)*.85);
          gl_FragColor=vec4(color,smoothstep(-.1,1.1,depth)*mix(.75,1.,smoothstep(0.,5.,depth)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const near = new THREE.PlaneGeometry(320, 90, 160, 60).rotateX(-Math.PI / 2).translate(0, -.42, -66), far = new THREE.PlaneGeometry(1600, 620).rotateX(-Math.PI / 2).translate(0, -.43, -420);
    for (const geometry of [near, far]) { const sea = new THREE.Mesh(geometry, material); sea.renderOrder = -1; root.add(sea); }
  }

  let land, smoke;
  function makeHorizon() {
    const haze = new THREE.Color(HAZE); land = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
    function tint(geometry, low, high, top, fade) {
      const p = geometry.attributes.position, colors = [], a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const h = Math.max(0, p.getY(i) / top); c.copy(a).lerp(b, h).multiplyScalar(.75 + noise(p.getX(i) * .13 + 60, p.getY(i) * .2 + p.getZ(i) * .12 + 60, 512) * .5).lerp(haze, Math.max(fade, .75 - h * 5)); colors.push(c.r, c.g, c.b); }
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals();
      return new THREE.Mesh(geometry, land);
    }
    for (const [x, z, height, radius, fade] of [[-105, -430, 92, 150, .38], [10, -500, 58, 110, .5]]) {
      const cone = new THREE.CylinderGeometry(radius * .07, radius, height, 96, 26, true), p = cone.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i) + height / 2, pz = p.getZ(i), t = py / height, angle = Math.atan2(pz, px);
        const pinch = 1 - .3 * Math.sin(t * Math.PI) + (noise(angle * 9 + 40, t * 6 + 3, 512) - .5) * .34 * (1 - t * .5);
        p.setXYZ(i, px * pinch, py - 2, pz * pinch);
      }
      const mountain = tint(cone, 0x2f6a3a, 0x6d6257, height, fade); mountain.position.set(x, 0, z); root.add(mountain);
    }
    const ridge = new THREE.PlaneGeometry(420, 1, 150, 8), p = ridge.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = p.getY(i) + .5, edge = Math.sin(Math.min(1, Math.max(0, (x + 210) / 420)) * Math.PI); p.setXYZ(i, x, t * edge * (12 + noise(x * .03 + 30, 2, 512) * 26 + noise(x * .12 + 30, 5, 512) * 7) - 1, -t * 22 + noise(x * .1 + 9, t * 5 + 9, 512) * 12 * t); }
    const hills = tint(ridge, 0x2c6b35, 0x6d9450, 34, .22); hills.position.set(215, 0, -300); hills.rotation.y = -.4; root.add(hills);
    const [smokeCanvas, s] = canvas(128, 128), glow = s.createRadialGradient(64, 64, 6, 64, 64, 62); glow.addColorStop(0, 'rgba(255,253,250,.75)'); glow.addColorStop(1, 'rgba(255,253,250,0)'); s.fillStyle = glow; s.fillRect(0, 0, 128, 128);
    smoke = new THREE.SpriteMaterial({ map: texture(smokeCanvas), fog: false, depthWrite: false });
    for (let i = 0; i < 5; i++) { const puff = new THREE.Sprite(smoke); puff.position.set(-103 + i * 8, 92 + i * 5, -430); puff.scale.setScalar(17 + i * 7); root.add(puff); }
  }

  function scatter(name, places, { shadow = true, tint } = {}) {
    const source = models.getObjectByName(name), dummy = new THREE.Object3D(), made = [];
    source.updateMatrixWorld(true);
    const base = source.matrixWorld.clone().invert();
    source.traverse(part => {
      if (!part.isMesh) return;
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, places.length), local = base.clone().multiply(part.matrixWorld);
      places.forEach(({ x, z, y = groundHeight(x, z), turn = 0, scale = 1, lean = 0 }, i) => { dummy.position.set(x, y, z); dummy.rotation.set(lean, turn, 0, 'YXZ'); dummy.scale.setScalar(scale); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix.clone().multiply(local)); if (tint) mesh.setColorAt(i, tint(part.material.name, i)); });
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); made.push(mesh);
    });
    return made;
  }

  const LAMPS = [[-8, -10.9], [-8, 10.9], [9.3, -10.9], [9.3, 10.9]];
  function makeProps() {
    scatter('palm_tree', [[-13.5, -13], [-18, -8, 1.15], [-20, 3], [-16, 13, 1.1], [13, -15, 1.05], [18.5, -9, 1.2], [22, -2], [17, 12, 1.1], [-7, 17], [6, 18, 1.2], [26, 8, 1.1], [-27, -5, 1.2], [-25, 12], [30, -12], [-34, 2, 1.1], [0, 23, 1.3]].map(([x, z, scale = 1]) => ({ x, z, scale, turn: range(0, 6.28) })));
    scatter('parasol', [[10.5, -11.5], [14.5, -5.5], [12.2, -17.5], [-11, -17], [20, -14.5], [-17, -18]].map(([x, z]) => ({ x, z, turn: range(0, 6), lean: range(-.1, .1) })));
    scatter('lounger', [[9.6, -10.7], [11.6, -11], [13.6, -4.8], [15.6, -5], [11.4, -16.8], [13.3, -16.9], [-11.9, -16.4], [-10, -16.2], [19.2, -13.8], [20.9, -14]].map(([x, z]) => ({ x, z, turn: Math.PI + range(-.25, .25) })));
    scatter('cooler', [[10.7, -9.7], [14.6, -3.7], [-6.6, 3.3]].map(([x, z]) => ({ x, z, turn: range(0, 6) })));
    scatter('surfboard', [[16.6, 1.5], [17.3, 1.9], [18.1, 2]].map(([x, z], i) => ({ x, z, turn: -1.1 + i * .16, lean: -.12, y: groundHeight(x, z) - .12 })));
    scatter('bar', [{ x: 16, z: 5.6, turn: -1.75 }]);
    scatter('tower', [{ x: -15.5, z: -20, turn: 2.75 }]);
    scatter('rocks', [{ x: 34, z: -27, scale: 2.2 }, { x: 40, z: -31, scale: 2.6, turn: 2 }, { x: -38, z: -27, scale: 2, turn: 1 }]);
    scatter('chair', [{ x: 6.2, z: 0, turn: -Math.PI / 2, y: 0 }]);
    const bleachers = [{ x: -9.4, z: -5.1, turn: Math.PI / 2, y: 0 }, { x: -9.4, z: 5.1, turn: Math.PI / 2, y: 0 }];
    scatter('bleacher', bleachers);
    for (const name of ['frame', 'lines']) { const part = models.getObjectByName(name).clone(true); part.traverse(m => { if (m.isMesh) { m.castShadow = name === 'frame'; m.receiveShadow = true; } }); root.add(part); }
    scatter('floodlight', LAMPS.map(([x, z]) => ({ x, z, turn: Math.atan2(-x, -z), y: groundHeight(x, z) })));
    const boats = scatter('boat', [{ x: -20, z: -58, turn: .4, y: -.45 }, { x: 34, z: -84, turn: 2.6, y: -.45, scale: 1.3 }, { x: 25, z: -23.5, turn: 1.1, y: -.25 }], { shadow: false });
    return { bleachers, boats };
  }

  function makeCrowd(bleachers) {
    const shirts = [0xd9482f, 0xf0b63a, 0x1f8a8c, 0xf4f1ea, 0x1f6fb5, 0x7a3fb0, 0x2f7a55, 0xe58aa4], skins = [0xffffff, 0xe0b394, 0xffe0c4, 0xa9785c], seats = [];
    for (const stand of bleachers) for (let row = 0; row < 4; row++) for (let seat = 0; seat < 13; seat++) if (next() < .7) seats.push({ x: stand.x - row * .8 - .13, z: stand.z + (seat - 6) * .66 + range(-.07, .07), y: .4 + row * .42, turn: Math.PI / 2 + range(-.25, .25), scale: range(.92, 1.06) });
    const looks = seats.map(() => [new THREE.Color(shirts[next() * shirts.length | 0]), new THREE.Color(skins[next() * skins.length | 0]), new THREE.Color().setHSL(.08, .4, range(.6, 1))]), plain = new THREE.Color(0xffffff);
    const meshes = scatter('fan', seats, { tint: (material, i) => (material === 'fanshirt' ? looks[i][0] : material === 'skin' ? looks[i][1] : material === 'hair' ? looks[i][2] : plain) });
    const rest = meshes.map(mesh => mesh.instanceMatrix.array.slice()), phases = seats.map(() => range(0, 6.28));
    let excitement = 0, tension = 0, wave = Infinity;
    return {
      cheer(amount) { excitement = Math.max(excitement, amount); },
      tense(amount) { tension = amount; },
      wave() { if (wave > 3) wave = -.4; },
      update(dt, now) {
        excitement = Math.max(0, excitement - dt * .45); wave += dt;
        const jump = Math.min(1, excitement * 1.6);
        meshes.forEach((mesh, m) => { const { array } = mesh.instanceMatrix; for (let i = 0; i < seats.length; i++) array[i * 16 + 13] = rest[m][i * 16 + 13] + Math.sin(now * (1.3 + tension * 5) + phases[i]) * (.006 + tension * .035) + tension * .05 + Math.max(0, Math.sin(Math.max(0, Math.min(1, (wave - (9.4 - seats[i].z) * .085) / .7)) * Math.PI)) * .42 + Math.abs(Math.sin(now * (6.5 + phases[i] * .3) + phases[i])) * .24 * jump; mesh.instanceMatrix.needsUpdate = true; });
      }
    };
  }

  function makeBanners() {
    const words = [['Nahuel Schmidt', '#1f5fa8', '#ffffff'], ['Copa del garaje', '#f0b63a', '#1b2440'], ['Vóley de playa', '#c8402f', '#ffffff']];
    const materials = words.map(([label, back, ink]) => {
      const [c, g] = canvas(768, 160); g.fillStyle = back; g.fillRect(0, 0, 768, 160); g.fillStyle = '#ffffff24'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 150 - 40, 160); g.lineTo(i * 150 + 60, 0); g.lineTo(i * 150 + 100, 0); g.lineTo(i * 150, 160); g.fill(); }
      g.fillStyle = ink; g.font = '700 82px Sora, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 384, 84);
      return new THREE.MeshStandardMaterial({ map: texture(c), roughness: .7, side: THREE.DoubleSide, envMapIntensity: .5 });
    });
    const panel = new THREE.PlaneGeometry(3.7, .77), stake = new THREE.CylinderGeometry(.025, .025, 1.05, 8), wood = models.getObjectByName('chair').getObjectByProperty('isMesh', true).material;
    const spots = [...[-5.7, -1.9, 1.9, 5.7].flatMap((x, i) => [[x, -12.6, 0, i], [x, 12.6, Math.PI, i + 1]]), ...[-7, -3.1, 3.1, 7].map((z, i) => [8, z, -Math.PI / 2, i])];
    for (const [x, z, turn, i] of spots) {
      const board = new THREE.Group(), face = new THREE.Mesh(panel, materials[i % 3]); face.position.y = .56; face.castShadow = true; board.add(face);
      for (const side of [-1.84, 1.84]) { const post = new THREE.Mesh(stake, wood); post.position.set(side, .48, -.03); board.add(post); }
      board.position.set(x, 0, z); board.rotation.y = turn; root.add(board);
    }
  }

  function makeNet() {
    const net = models.getObjectByName('net').clone(true), hit = { value: new THREE.Vector3(0, 0, 0) };
    const sway = shader => {
      shader.uniforms.hit = hit; shader.uniforms.time = time;
      shader.vertexShader = 'uniform vec3 hit; uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { float loose=smoothstep(4.35,3.4,abs(position.x)); float d=distance(position.xy,hit.xy); transformed.z+=loose*(sin(time*1.6+position.x*1.3)*.012+hit.z*exp(-d*d*.9)); }`);
    };
    net.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.onBeforeCompile = sway; m.castShadow = true; m.frustumCulled = false; } });
    root.add(net);
    let strength = 0, clock = 0;
    return { strike(x, y, side) { hit.value.x = x; hit.value.y = y; strength = -side * .42; clock = 0; }, update(dt) { clock += dt; hit.value.z = strength * Math.exp(-clock * 3.4) * Math.cos(clock * 13); } };
  }

  makeSand(); makeSea(); makeHorizon(); makeBanners();
  const { bleachers, boats } = makeProps(), crowd = makeCrowd(bleachers), net = makeNet();
  const skies = new Map(), glows = makeGlows();
  let lampGlass;
  models.getObjectByName('floodlight').traverse(part => { if (part.isMesh && part.material.name === 'lamp') lampGlass = part.material; });
  function makeGlows() {
    const [c, g] = canvas(128, 128), shine = g.createRadialGradient(64, 64, 2, 64, 64, 63); shine.addColorStop(0, 'rgba(255,250,232,.95)'); shine.addColorStop(.25, 'rgba(255,244,214,.35)'); shine.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = shine; g.fillRect(0, 0, 128, 128);
    const material = new THREE.SpriteMaterial({ map: texture(c), blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    return LAMPS.map(([x, z]) => { const glow = new THREE.Sprite(material), size = Math.hypot(x, z); glow.position.set(x - x / size * .5, groundHeight(x, z) + 6.95, z - z / size * .5); glow.scale.set(4.6, 3.6, 1); root.add(glow); return glow; });
  }
  const float = boats.map(mesh => mesh.instanceMatrix.array.slice());
  return {
    root, net, crowd,
    setHour(name) {
      const hour = HOURS[name], { sea } = hour;
      if (!skies.has(name)) { const sky = makeSky(hour.sky); skies.set(name, { sky, environment: new THREE.PMREMGenerator(renderer).fromEquirectangular(sky).texture }); }
      seaLight.haze.value.set(hour.haze); seaLight.sunDirection.value.set(...sea.from).normalize(); seaLight.tone.value.set(...sea.tone); seaLight.reflection.value.set(...sea.reflection); seaLight.glintColor.value.set(...sea.glint);
      land.color.set(hour.land); smoke.color.set(hour.smoke); lampGlass.emissive.set(0xfff4da); lampGlass.emissiveIntensity = hour.lamp;
      for (const glow of glows) glow.visible = hour.lamp > 1;
      return { ...hour, ...skies.get(name) };
    },
    update(dt) {
      time.value += dt; net.update(dt); crowd.update(dt, time.value);
      boats.forEach((mesh, m) => { for (let i = 0; i < 2; i++) mesh.instanceMatrix.array[i * 16 + 13] = float[m][i * 16 + 13] + Math.sin(time.value * .9 + i * 2) * .09; mesh.instanceMatrix.needsUpdate = true; });
    }
  };
}
