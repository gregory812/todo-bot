// The mascot dances on the line of a row when a task is marked done. If the server has public/mascot.glb
// (a rigged character with one or more dance clips), it is shown with a random clip each time; otherwise a small figure built here, a street
// dancer inspired by Victor Hugo's "Notre-Dame de Paris". three.js is loaded only when the mascot is on.
(() => {
  const SRC = '/vendor/three-r128.min.js';
  const LOADER = '/vendor/GLTFLoader-r128.js';
  const MAX_SECONDS = 3; // a longer clip of the model is cut off
  const LINE_PAUSE = 3000; // the dance in a window: the rest before each dance
  let last = -1; // the previous clip, so that the same dance is not shown twice in a row
  let model, loading, renderer, scene, camera, girl, parts, frame, timer;
  let decor, shots = [], lastShot; // the lights, floor and confetti of the stage, and the camera shots not used yet
  let run = 0; // changes on every stop(), so that a show stopped while loading does not start

  const script = (src) => new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = src;
    tag.onload = resolve;
    tag.onerror = () => { tag.remove(); reject(new Error(src + ' did not load')); };
    document.head.append(tag);
  });

  function load() {
    loading ||= script(SRC).then(async () => {
      try { await loadModel(); } catch { build(); } // no model file: the built-in figure
    }).catch((e) => { loading = null; throw e; });
    return loading;
  }

  function createRenderer() {
    renderer = new window.THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 3));
    renderer.domElement.className = 'dancer';
    renderer.domElement.setAttribute('aria-hidden', 'true');
  }

  async function loadModel() {
    const T = window.THREE;
    await script(LOADER);
    const gltf = await new Promise((resolve, reject) => new T.GLTFLoader().load('/mascot.glb?v=2', resolve, undefined, reject));
    const bones = [];
    gltf.scene.traverse((o) => {
      if (o.isBone) bones.push(o);
      if (!o.isSkinnedMesh) return;
      o.frustumCulled = false; // the pose goes far from the initial bounds
      o.material = new T.MeshLambertMaterial({ map: o.material.map, skinning: true, alphaTest: 0.5, side: T.DoubleSide });
    });
    const mixer = new T.AnimationMixer(gltf.scene);
    // the space each dance needs, measured by the bones over the whole clip
    const boxes = gltf.animations.map((clip) => {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      const box = new T.Box3();
      for (let i = 0; i <= 30; i++) {
        mixer.setTime(Math.min(clip.duration, MAX_SECONDS) * i / 31);
        gltf.scene.updateMatrixWorld(true);
        for (const bone of bones) box.expandByPoint(bone.getWorldPosition(new T.Vector3()));
      }
      return box;
    });
    // the height is common to all clips, so the figure keeps its size from dance to dance
    const all = boxes.reduce((sum, box) => sum.union(box), new T.Box3());
    const pad = (all.max.y - all.min.y) * 0.07; // the body is wider than its bones
    all.expandByScalar(pad);
    const size = all.getSize(new T.Vector3());
    createRenderer();
    renderer.outputEncoding = T.sRGBEncoding;
    scene = new T.Scene();
    scene.add(gltf.scene, new T.HemisphereLight(0xffffff, 0x886655, 1.1));
    const sun = new T.DirectionalLight(0xffffff, 0.5);
    sun.position.set(1, 2, 3);
    scene.add(sun);
    camera = new T.OrthographicCamera(-1, 1, all.max.y, all.min.y, 0, size.z + size.y * 4);
    camera.position.z = all.max.z + size.y * 2;
    const dances = gltf.animations.map((clip, i) => ({
      clip, left: boxes[i].min.x - pad, right: boxes[i].max.x + pad, duration: Math.min(clip.duration, MAX_SECONDS),
    }));
    const center = all.getCenter(new T.Vector3());
    model = { mixer, dances, height: size.y, center, floor: all.min.y + pad, front: camera.position.z, far: camera.far };
  }

  // picks a random dance and fits the camera to it
  function nextDance() {
    let i = Math.floor(Math.random() * model.dances.length);
    if (i === last) i = (i + 1) % model.dances.length;
    last = i;
    const dance = model.dances[i];
    model.mixer.stopAllAction();
    model.mixer.clipAction(dance.clip).play();
    camera.left = dance.left;
    camera.right = dance.right;
    camera.updateProjectionMatrix();
    model.duration = dance.duration;
    model.aspect = (dance.right - dance.left) / model.height;
  }

  function build() {
    const T = window.THREE;
    createRenderer();
    scene = new T.Scene();
    // looks straight ahead: the ground (y = 0) is at 95% of the canvas height
    camera = new T.PerspectiveCamera(24, 1, 1, 50);
    camera.position.set(0, 1.35, 7.06);
    camera.lookAt(0, 1.35, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x9a6a4a, 0.85));
    const sun = new T.DirectionalLight(0xffffff, 0.55);
    sun.position.set(3, 5, 4);
    scene.add(sun);

    const mat = (color) => new T.MeshLambertMaterial({ color });
    const skin = mat(0xd9a070), hair = mat(0x24140f), white = mat(0xfff4e6), dark = mat(0x3a2015),
      crimson = mat(0xb3243b), saffron = mat(0xf2a622), lips = mat(0xb8434e), blush = mat(0xd9805f), gold = mat(0xffcc33);
    const ball = new T.SphereGeometry(1, 28, 20);
    const mesh = (parent, geometry, material, [x, y, z], [sx, sy, sz] = [1, 1, 1]) => {
      const m = new T.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };
    const group = (parent, x, y, z) => {
      const g = new T.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    girl = group(scene, 0, 0, 0);

    const hips = group(girl, 0, 0.86, 0);
    // a long striped skirt
    const skirt = group(hips, 0, 0.14, 0);
    const stripes = [crimson, saffron, crimson];
    stripes.forEach((material, i) => {
      material.side = T.DoubleSide;
      const top = 0.19 + i * 0.12, bottom = top + 0.12;
      mesh(skirt, new T.CylinderGeometry(top, bottom, 0.22, 28, 1, true), material, [0, -0.11 - i * 0.215, 0]);
    });
    mesh(skirt, new T.TorusGeometry(0.55, 0.022, 8, 40), gold, [0, -0.65, 0]).rotation.x = Math.PI / 2;
    mesh(hips, new T.TorusGeometry(0.2, 0.045, 8, 28), saffron, [0, 0.14, 0]).rotation.x = Math.PI / 2; // sash
    const chest = group(hips, 0, 0.1, 0); // bends and twists above the waist
    mesh(chest, ball, white, [0, 0.29, 0], [0.24, 0.3, 0.18]); // blouse
    mesh(chest, ball, gold, [0, 0.17, 0.01], [0.225, 0.2, 0.19]); // golden bodice
    mesh(chest, ball, skin, [0, 0.54, 0], [0.08, 0.12, 0.08]); // neck

    const head = group(chest, 0, 0.55, 0);
    mesh(head, ball, hair, [0, 0.47, -0.07], [0.46, 0.45, 0.4]);
    mesh(head, ball, skin, [0, 0.39, 0.04], [0.37, 0.39, 0.35]);
    for (const x of [-0.17, 0.17]) mesh(head, ball, hair, [x, 0.7, 0.19], [0.23, 0.11, 0.17]).rotation.z = -x * 2; // fringe
    const mouth = mesh(head, ball, lips, [0, 0.2, 0.37], [0.07, 0.03, 0.02]);
    mesh(head, ball, skin, [0, 0.33, 0.39], [0.035, 0.045, 0.035]); // nose
    for (const x of [-0.22, 0.22]) mesh(head, ball, blush, [x, 0.28, 0.31], [0.065, 0.035, 0.03]);
    const eyes = [-0.14, 0.14].map((x) => {
      const eye = group(head, x, 0.43, 0.37);
      mesh(eye, ball, dark, [0, 0, 0], [0.058, 0.075, 0.035]);
      mesh(eye, ball, white, [0.017, 0.028, 0.032], [0.019, 0.022, 0.01]);
      mesh(eye, new T.CylinderGeometry(0.008, 0.013, 0.08, 6), dark, [Math.sign(x) * 0.065, 0.055, 0.01]).rotation.z = -Math.sign(x) * 1.05;
      return eye;
    });
    // a red headscarf band with coins, golden earrings
    mesh(head, new T.TorusGeometry(0.39, 0.03, 8, 40), crimson, [0, 0.66, -0.02]).rotation.x = Math.PI / 2 - 0.22;
    for (let i = -2; i <= 2; i++) mesh(head, ball, gold, [i * 0.09, 0.72 - Math.abs(i) * 0.012, 0.36 - i * i * 0.022], [0.028, 0.032, 0.015]);
    for (const x of [-0.39, 0.39]) mesh(head, new T.TorusGeometry(0.07, 0.015, 8, 20), gold, [x, 0.22, 0.04]);

    // two braids: each link follows the one above with a delay
    const braids = [-1, 1].map((side) => {
      const links = [];
      let link = group(head, side * 0.36, 0.34, -0.08);
      for (let i = 0; i < 4; i++) {
        mesh(link, ball, hair, [side * 0.02, -0.07, 0], [0.1 - i * 0.012, 0.11, 0.1 - i * 0.012]);
        links.push(link);
        link = group(link, side * 0.025, -0.15, 0);
      }
      mesh(link, ball, gold, [0, 0, 0], [0.05, 0.05, 0.05]);
      return links;
    });

    // a limb of two bones with rounded joints, posed every frame by reach()
    const bone = (material, r1, r2) => {
      const g = group(girl, 0, 0, 0);
      mesh(g, new T.CylinderGeometry(r2, r1, 1, 14), material, [0, 0.5, 0]);
      return g;
    };
    const limb = (r, length, end, endScale, upperMat) => ({
      length, upper: bone(upperMat, r, r * 0.85), lower: bone(skin, r * 0.85, r * 0.65),
      joint: mesh(girl, ball, skin, [0, 0, 0], [r * 0.85, r * 0.85, r * 0.85]),
      top: mesh(girl, ball, upperMat, [0, 0, 0], [r * 1.3, r * 1.3, r * 1.3]),
      end: mesh(girl, ball, end, [0, 0, 0], endScale),
    });
    const arms = [0, 1].map(() => limb(0.07, 0.34, skin, [0.07, 0.075, 0.06], white));
    const legs = [0, 1].map(() => limb(0.085, 0.41, crimson, [0.095, 0.065, 0.15], skin));

    // the tambourine is in her right hand
    const tambourine = group(girl, 0, 0, 0);
    mesh(tambourine, new T.TorusGeometry(0.17, 0.035, 10, 28), dark, [0, 0, 0]);
    mesh(tambourine, ball, white, [0, 0, 0], [0.16, 0.16, 0.015]);
    for (let i = 0; i < 6; i++) mesh(tambourine, ball, gold, [Math.cos(i) * 0.19, Math.sin(i) * 0.19, 0.02], [0.035, 0.035, 0.02]);

    parts = { skirt, hips, chest, head, mouth, eyes, arms, legs, braids, tambourine };
  }

  // the floor of the stage: 'cube' is a dance floor in the colors of a Rubik's cube, 'circle' is a circle of light
  const FLOOR = 'cube';
  const STICKERS = [0xd92b2b, 0xff7a00, 0xffd500, 0x009e4f, 0x0057d9, 0xf4f4f4];
  const TILES = 6, BEAT = 0.3; // squares on a side; seconds between the changes of the lights

  // a solid slab under the feet: blinking squares on top, one row of cube stickers on every side, a closed bottom
  function cubeFloor(T, group, h, x, y, z) {
    const side = h, cell = side / TILES;
    const slab = new T.Mesh(new T.BoxGeometry(side + cell * 0.2, cell, side + cell * 0.2),
      new T.MeshBasicMaterial({ color: 0x101010 }));
    slab.position.set(x, y - cell / 2 - h * 0.004, z); // its top is just under the squares
    group.add(slab);
    const square = (options) => {
      const m = new T.Mesh(new T.PlaneGeometry(cell * 0.86, cell * 0.86), new T.MeshBasicMaterial(options));
      group.add(m);
      return m;
    };
    const tile = (material) => ({ material, color: Math.floor(Math.random() * STICKERS.length), lit: Math.random() < 0.4 });
    const tiles = [], edge = [];
    for (let row = 0; row < TILES; row++) {
      for (let column = 0; column < TILES; column++) {
        const m = square({ transparent: true, opacity: 0.92, depthWrite: false, side: T.DoubleSide });
        m.rotation.x = -Math.PI / 2;
        m.position.set(x + (column + 0.5) * cell - side / 2, y, z + (row + 0.5) * cell - side / 2);
        tiles.push(tile(m.material));
      }
    }
    // the stickers of the sides, in their order around the slab
    for (let face = 0; face < 4; face++) {
      const turn = face * Math.PI / 2, out = side / 2 + cell * 0.1 + h * 0.002;
      for (let i = 0; i < TILES; i++) {
        const along = (i + 0.5) * cell - side / 2;
        const m = square({});
        m.rotation.y = turn;
        m.position.set(x + Math.sin(turn) * out + Math.cos(turn) * along, slab.position.y,
          z + Math.cos(turn) * out - Math.sin(turn) * along);
        edge.push(tile(m.material));
      }
    }
    return { tiles, edge, beat: -1 };
  }

  // on each beat a row or a column is turned, as on the cube, and other squares light up
  function blink(floor, s) {
    const { tiles, edge } = floor, beat = Math.floor(s / BEAT);
    if (beat !== floor.beat) {
      floor.beat = beat;
      const line = Math.floor(Math.random() * TILES), across = beat % 2;
      const cells = Array.from({ length: TILES }, (_, i) => tiles[across ? line * TILES + i : i * TILES + line]);
      const colors = cells.map((tile) => tile.color);
      cells.forEach((tile, i) => { tile.color = colors[(i + 1) % TILES]; });
      tiles.forEach((tile) => { tile.lit = Math.random() < 0.4; });
      const last = edge[edge.length - 1].color; // the sides go around the slab
      for (let i = edge.length - 1; i > 0; i--) edge[i].color = edge[i - 1].color;
      edge[0].color = last;
      edge.forEach((tile) => { tile.lit = Math.random() < 0.4; });
    }
    const fade = 1 - (s % BEAT) / BEAT; // a flash that goes out
    [...tiles, ...edge].forEach((tile) => { tile.material.color.setHex(STICKERS[tile.color]).multiplyScalar(tile.lit ? 0.75 + 0.25 * fade : 0.42); });
  }

  // the stage of a window: colored spotlights, the floor and confetti
  function dressStage() {
    const T = window.THREE;
    const h = model ? model.height : 2.2; // the size of the figure in the units of its scene
    const x = model ? model.center.x : 0, y = model ? model.floor : 0, z = model ? model.center.z : 0;
    const group = new T.Group();
    const lamps = [-1, 1].map((side) => {
      const lamp = new T.DirectionalLight(0xffffff, 0);
      lamp.position.set(side * 3, 1, -1); // from the sides and a little behind: a colored rim
      scene.add(lamp);
      return lamp;
    });
    const glow = (geometry, opacity) => {
      const m = new T.Mesh(geometry, new T.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: T.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      group.add(m);
      return m.material;
    };
    const floor = FLOOR === 'cube' ? cubeFloor(T, group, h, x, y, z) : null;
    const circle = floor ? [] : [glow(new T.CircleGeometry(h * 0.36, 48), 0.22), glow(new T.RingGeometry(h * 0.38, h * 0.41, 48), 0.75)];
    const count = 90, places = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const bits = Array.from({ length: count }, (_, i) => {
      new T.Color().setHSL(i / count, 0.9, 0.55).toArray(colors, i * 3);
      return { x: (Math.random() - 0.5) * h * 1.6, z: (Math.random() - 0.5) * h, delay: Math.random() * 0.35, sway: Math.random() * 6 };
    });
    const dots = new T.BufferGeometry();
    dots.setAttribute('position', new T.BufferAttribute(places, 3));
    dots.setAttribute('color', new T.BufferAttribute(colors, 3));
    // points are squares by default (phones draw them so): a texture with a circle cuts the corners off
    const round = el('canvas', { width: 32, height: 32 }), pen = round.getContext('2d');
    pen.fillStyle = '#fff';
    pen.arc(16, 16, 16, 0, Math.PI * 2);
    pen.fill();
    const confetti = new T.Points(dots, new T.PointsMaterial({ size: 3 * renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: true,
      map: new T.CanvasTexture(round), alphaTest: 0.5 }));
    confetti.frustumCulled = false;
    group.add(confetti);
    scene.add(group);
    let head = model ? null : parts.head;
    if (model) scene.traverse((o) => { if (!head && o.isBone && /head$/i.test(o.name)) head = o; });
    decor = { group, lamps, floor, circle, confetti, bits, head: head || group, h, x, y, z };
  }

  // shots of the camera: p goes from 0 to 1 during the dance; turn is the angle around the figure, tilt is the angle
  // from above, zoom is the closeness, and focus is the height looked at (0 is the floor, 1 is the top)
  // or 'head': a close-up that follows the head. Two more may be given: follow (from 0 to 1) moves the look to the
  // head, and roll leans the horizon
  const CUTS = [[0, 0.2, 1, 0.5], [0.7, 0.05, 1.3, 0.55], [-1.3, 0.3, 1, 0.5], [0, 0.1, 1.9, 'head'], [Math.PI, 0.35, 1, 0.5], [-0.5, 0.15, 1.2, 0.5]];
  const SHOTS = [
    (p) => [ease(p) * Math.PI * 2, 0.22, 1, 0.5], // a flight around
    (p) => CUTS[Math.min(CUTS.length - 1, Math.floor(p * CUTS.length))], // quick cuts
    (p) => [(1 - ease(p)) * -Math.PI * 1.3, 1 - 0.9 * ease(p), 0.85 + 0.45 * ease(p), 0.5], // a drone coming down
    // a swing from side to side with a leaning horizon
    (p) => [Math.sin(p * Math.PI * 3) * 1.1, 0.15, 1.1, 0.5, 0, Math.sin(p * Math.PI * 3) * 0.22],
    // from the face away to the whole figure
    (p) => [0.5 * (1 - ease(p)), 0.08, 2.2 - 1.2 * ease(p), 0.5, 1 - ease(p)],
    (p) => [p * Math.PI * 1.5, 1.15 - 0.35 * ease(p), 0.95, 0.4], // a carousel seen from above
    (p) => [-0.9 + 1.8 * ease(p), -0.04 + 0.34 * ease(p), 1.15, 0.55], // rising from the level of the floor, past the figure
  ];

  const BELOW = 0.25; // the frame of the stage goes on downwards by this part of its height
  function film(shot, p, s) {
    const [turn, tilt, zoom, focus, follow = focus === 'head' ? 1 : 0, roll = 0] = SHOTS[shot](p);
    const { h, x, y, z, lamps, floor, circle, confetti, bits } = decor;
    const far = model ? h * 4 : 7.06;
    const look = new window.THREE.Vector3(x, y + h * (focus === 'head' ? 0.5 : focus), z);
    if (follow) {
      const face = decor.head.getWorldPosition(new window.THREE.Vector3());
      if (!model) face.y += 0.35; // the point of the built-in head is at its chin
      look.lerp(face, follow);
    }
    camera.position.set(look.x + Math.sin(turn) * Math.cos(tilt) * far, look.y + Math.sin(tilt) * far, look.z + Math.cos(turn) * Math.cos(tilt) * far);
    camera.lookAt(look);
    camera.rotateZ(roll);
    camera.zoom = zoom * 0.86;
    // the picture is raised in the frame, more so in a view from above, where the floor goes down
    const { width, height } = decor.size;
    camera.setViewOffset(width, height, 0, height * ((model ? 0.14 : 0.04) + 0.08 * Math.max(0, tilt)),
      width, height * (1 + BELOW)); // updates the projection
    // the colors of the lamps go around the color wheel, the circle takes the color of one of them
    lamps.forEach((lamp, i) => { lamp.color.setHSL((s * 0.35 + i * 0.5) % 1, 1, 0.55); lamp.intensity = 0.9 + 0.3 * Math.sin(s * 11 + i * Math.PI); });
    if (floor) blink(floor, s);
    circle.forEach((material) => material.color.copy(lamps[0].color));
    // confetti falls in the last part of the dance
    const places = confetti.geometry.attributes.position;
    bits.forEach((bit, i) => {
      const fall = clamp((p - 0.55 - bit.delay * 0.5) / 0.45);
      places.setXYZ(i, x + bit.x + Math.sin(s * 5 + bit.sway) * h * 0.04, fall ? y + h * 1.15 * (1 - fall) : y - h * 100, z + bit.z);
    });
    places.needsUpdate = true;
  }

  // sets the camera and the canvas for the stage of the given size
  function prepareStage(width, height) {
    if (model) nextDance();
    if (!decor) dressStage();
    decor.group.visible = true;
    decor.size = { width, height };
    if (model) {
      const half = model.height / 2;
      Object.assign(camera, { top: half, bottom: -half, left: -half * width / height, right: half * width / height, far: model.height * 12 });
    } else camera.aspect = width / height;
    const canvas = renderer.domElement;
    canvas.style.cssText = '';
    renderer.setSize(width, Math.round(height * (1 + BELOW)));
    return canvas;
  }

  // back to the plain view from the front, without the stage
  function frontView() {
    if (!decor) return;
    decor.group.visible = false;
    decor.lamps.forEach((lamp) => { lamp.intensity = 0; });
    camera.zoom = 1;
    camera.clearViewOffset();
    if (model) {
      Object.assign(camera, { top: model.center.y + model.height / 2, bottom: model.center.y - model.height / 2, far: model.far });
      camera.position.set(0, 0, model.front);
      camera.rotation.set(0, 0, 0);
    } else {
      camera.aspect = 1;
      camera.position.set(0, 1.35, 7.06);
      camera.lookAt(0, 1.35, 0);
    }
    camera.updateProjectionMatrix();
  }

  const SPEED = 1.7; // how much faster than real time the choreography is played
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10); // starts and stops softly
  const span = (s, from, to) => ease(clamp((s - from) / (to - from)));
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  // bends a two-bone limb so that it starts at "from" and ends at "to"; "pole" is where the joint points
  function reach(limb, from, to, pole) {
    const T = window.THREE, l = limb.length;
    const dir = to.clone().sub(from);
    const d = Math.min(dir.length(), l * 1.999);
    dir.normalize();
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const joint = from.clone().addScaledVector(dir, d / 2).addScaledVector(side, Math.sqrt(l * l - d * d / 4));
    const end = from.clone().addScaledVector(dir, d);
    for (const [bone, a, b] of [[limb.upper, from, joint], [limb.lower, joint, end]]) {
      bone.position.copy(a);
      const along = b.clone().sub(a);
      bone.scale.y = along.length();
      bone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), along.normalize());
    }
    limb.top.position.copy(from);
    limb.joint.position.copy(joint);
    limb.end.position.copy(end);
  }

  // pose at time s (seconds); returns how far the canvas has moved and its opacity
  function pose(s) {
    const T = window.THREE, V = (p) => new T.Vector3(...p);
    const { skirt, hips, chest, head, mouth, eyes, arms, legs, braids, tambourine } = parts;
    const end = 5.4;
    const leave = span(s, 4.2, 4.6); // turns sideways and walks off
    // side steps with waves, then a spin with raised arms, then a bow
    const groove = span(s, 0.2, 0.7) * (1 - span(s, 3.25, 3.65));
    const up = span(s, 1.9, 2.35) * (1 - span(s, 3.2, 3.6));
    const spin = span(s, 2.2, 3.2);
    const bow = span(s, 3.5, 3.9) * (1 - span(s, 3.95, 4.3));
    const beat = (s - 0.2) * Math.PI * 2 * 0.95; // one sway there and back is about a second
    const sway = Math.sin(beat) * groove;
    const bounce = Math.cos(beat * 2) * groove;
    const walk = s * 9;

    girl.rotation.y = spin * Math.PI * 2 + leave * Math.PI * 0.45;
    girl.scale.setScalar(Math.max(0.01, span(s, 0, 0.35)));
    hips.position.set(sway * 0.17, 0.86 - 0.05 * bounce - 0.06 * bow + leave * Math.abs(Math.sin(walk)) * 0.04, 0);
    hips.rotation.set(0, sway * 0.22, -sway * 0.13);
    chest.rotation.set(bow * 0.75, -sway * 0.32, sway * 0.2);
    head.rotation.set(bow * 0.15 - up * 0.12, Math.sin(beat - 0.6) * 0.18 * groove,
      -Math.sin(beat - 0.5) * 0.17 * groove);
    mouth.scale.set(0.07, 0.045, 0.03);
    const blink = 1 - 0.9 * Math.max(0, 1 - Math.abs((s % 1.7) - 1.2) / 0.08);
    eyes.forEach((eye) => { eye.scale.y = blink * (1 - bow * 0.85); });
    braids.forEach((links, i) => links.forEach((link, j) => {
      // swing with the dance and fly outwards in the spin
      link.rotation.z = (Math.sin(beat - 0.8 - j * 0.5) * 0.16 * groove + (i ? 1 : -1) * 0.3 * Math.sin(Math.PI * spin)) * (j ? 0.7 : 1);
    }));
    // the skirt lags behind the hips and flies out in the spin
    const flare = 1 + 0.25 * Math.sin(Math.PI * spin) + 0.05 * Math.abs(bounce);
    skirt.scale.set(flare, 1 - (flare - 1) * 0.6, flare);
    skirt.rotation.z = Math.sin(beat - 0.9) * 0.12 * groove;

    girl.updateMatrixWorld(true);
    // a point given in the space of a body part, converted to the space of the girl
    const at = (part, p) => girl.worldToLocal(part.localToWorld(V(p)));
    legs.forEach((leg, i) => {
      const side = i ? 1 : -1;
      const lift = Math.max(0, -side * Math.sin(beat)) * groove; // the free leg lifts on the other side's weight
      const step = Math.sin(walk + (i ? Math.PI : 0));
      const foot = [side * (0.2 + 0.1 * groove), 0.08 + 0.13 * lift + leave * Math.max(0, Math.cos(walk + (i ? Math.PI : 0))) * 0.14,
        0.04 + 0.1 * lift + leave * step * 0.26];
      reach(leg, at(hips, [side * 0.14, -0.03, 0]), V(foot), V([side * 0.15, 0, 1]));
    });
    arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      // hand positions relative to the chest, blended from one move to the next
      let hand = [side * 0.42, -0.14, 0.08];
      const wave = Math.sin(beat - side * 0.9);
      hand = mix(hand, [side * (0.56 + 0.06 * wave), 0.36 + 0.24 * wave, 0.24], groove);
      hand = mix(hand, [side * (0.74 + 0.07 * Math.sin(beat * 2)), 0.88 + 0.07 * bounce, 0.18], up);
      hand = mix(hand, side < 0 ? [-0.02, 0.2, 0.34] : [0.62, 0.2, -0.12], bow);
      hand = mix(hand, [side * 0.3, -0.24, 0.08 + leave * -Math.sin(walk + (i ? Math.PI : 0)) * 0.16], leave);
      reach(arm, at(chest, [side * 0.23, 0.42, 0]), at(chest, hand), V([side, -0.5, -0.45]));
    });

    const right = arms[1].end.position;
    tambourine.position.set(right.x + 0.1, right.y + 0.06, right.z + 0.03);
    tambourine.rotation.set(0, 0, Math.sin(s * 22) * 0.25 * up); // she shakes it with raised arms

    const away = clamp((s - 4.45) / 0.95);
    return { x: away * away * 130, opacity: clamp((end - s) / 0.4), done: s >= end };
  }

  function stop() {
    run++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    clearWall();
    renderer?.domElement.remove();
  }

  // the model plays its clip once, in real time
  function poseModel(t) {
    model.mixer.setTime(Math.min(t, model.duration - 0.001));
    return { x: 0, opacity: clamp((model.duration - t) / 0.3) * clamp(t / 0.15), done: t >= model.duration };
  }

  const ROOM = 2; // a turned figure is wider than one seen from the front

  // the camera next to a task: 'orbit' flies all the way around the figure and the wall; 'swing' turns to one side,
  // then to the other. Both come back to the front; side is -1 or 1
  const ROW_SHOT = 'orbit';
  function swing(p, side) {
    const turn = side * (ROW_SHOT === 'orbit' ? Math.PI * 2 * p * p * (3 - 2 * p) : 1.4 * Math.sin(p * Math.PI * 2));
    const x = model ? model.pivot : 0, z = model ? model.center.z : 0; // the point the camera goes around
    const far = model ? model.front - z : 7.06;
    camera.position.set(x + Math.sin(turn) * far, model ? 0 : 1.35, z + Math.cos(turn) * far);
    camera.rotation.set(0, turn, 0);
    return turn;
  }

  const WALL_DEPTH = 14; // px between the figure and the wall
  // the text of the task is a wall behind the figure: it turns and shifts in step with the camera
  let wall; // the element that is turned now
  // the wall is as wide as the text itself: a short word makes a short wall, a wrapped text takes the whole width;
  // measured before the element is turned
  function textWidth(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const right = Math.max(...Array.from(range.getClientRects(), (r) => r.right));
    const box = element.getBoundingClientRect();
    return Math.min(box.width, right - box.left + 2); // 2px is the padding of the text
  }
  function turnWall(element, turn, width) {
    if (element !== wall) clearWall(); // redrawing the list replaces the element
    wall = element;
    if (!wall) return;
    wall.classList.add('wall');
    wall.style.setProperty('--wall', width + 'px');
    wall.style.transformOrigin = `${width / 2}px 50%`; // the axis goes through the figure in the middle of the wall
    // the far perspective keeps a long text inside the screen
    const view = `perspective(${Math.max(300, width * 3)}px)`;
    if (ROW_SHOT === 'orbit') {
      // a sheet of glass a little behind the figure, turned as much as the camera: from behind it is in front of her
      wall.classList.add('glass');
      wall.classList.toggle('behind', Math.cos(turn) < 0);
      wall.style.transform = `${view} translateZ(${WALL_DEPTH}px) rotateY(${-turn}rad) translateZ(${-WALL_DEPTH}px)`;
    } else wall.style.transform = `${view} translateX(${Math.sin(turn) * 16}px) rotateY(${-turn * 0.5}rad)`;
  }
  function clearWall() {
    if (!wall) return;
    wall.classList.remove('wall', 'glass', 'behind');
    wall.style.transform = wall.style.transformOrigin = '';
    wall.style.removeProperty('--wall');
    wall = null;
  }

  // picks the next dance and sizes the canvas of the given height for it
  function prepare(height) {
    frontView();
    if (model) {
      nextDance();
      // the frame is centered on the dance, so that the camera can go around it
      model.pivot = (camera.left + camera.right) / 2;
      const half = (camera.right - camera.left) / 2 * ROOM;
      Object.assign(camera, { left: -half, right: half });
      camera.updateProjectionMatrix();
      model.aspect = 2 * half / model.height;
    }
    swing(0, 1);
    const width = Math.round(height * (model ? model.aspect : 1));
    const canvas = renderer.domElement;
    canvas.style.cssText = ''; // the previous show may have placed it in another way
    renderer.setSize(width, height);
    return { canvas, width };
  }

  // plays the dance once; move(x) places the canvas on every frame
  function play(move, done) {
    const canvas = renderer.domElement;
    let start;
    const draw = (now) => {
      start ??= now;
      const s = (now - start) / 1000;
      const state = model ? poseModel(s) : pose(s * SPEED);
      move(state.x, s);
      canvas.style.opacity = state.opacity;
      renderer.render(scene, camera);
      if (!state.done) frame = requestAnimationFrame(draw);
      else {
        canvas.remove();
        done?.();
      }
    };
    draw(performance.now());
  }

  // shows the dancer on the line of the row; rect is the row's position at the moment of the click
  // getRect() tells where the row is now, so the mascot moves together with the tree;
  // onStart(seconds) is called if the dance does start, with its length
  async function show(getRect, onStart) {
    stop();
    const current = run, asked = performance.now();
    try { await load(); } catch { return; } // no WebGL or no network: simply no mascot
    if (current !== run || performance.now() - asked > 1000) return; // stopped, or too late to react to this click
    let rect = getRect();
    if (!rect) return;
    const height = Math.round(rect.height); // never taller than the row, the feet stand on its bottom line
    const { canvas, width } = prepare(height);
    let measured, across = 0; // the text element and the width of its text
    const follow = () => {
      rect = getRect() || rect; // a row that is gone leaves the mascot where it was
      // redrawing the list replaces the element, the new one is not turned yet
      if (rect.text && rect.text !== measured) across = textWidth(measured = rect.text);
      const top = rect.bottom - height * (model ? 1 : 0.95);
      // rect.left is the right edge of the checkbox, 8px before the text: the figure stands in the middle of the text
      const middle = across ? 8 + across / 2 : height * 0.45;
      canvas.style.left = rect.left + middle - width / 2 + 'px';
      canvas.style.top = top + 'px';
      // it goes under the pinned header together with its row
      // the demo of the project site has no pinned header
      const head = document.querySelector('.head')?.getBoundingClientRect().bottom ?? 0;
      canvas.style.clipPath = `inset(${Math.max(0, head - top)}px 0 0 0)`;
    };
    follow();
    document.body.append(canvas);
    const side = Math.random() < 0.5 ? -1 : 1;
    const length = model ? model.duration : 5.4 / SPEED;
    play((x, s) => {
      const turn = swing(clamp(s / length), side);
      follow();
      turnWall(rect.text, turn, across);
      // seen from behind, the figure goes under the wall (which is under the pinned header)
      canvas.style.zIndex = ROW_SHOT === 'orbit' && Math.cos(turn) < 0 ? 4 : '';
      canvas.style.transform = `translateX(${x}px)`;
    }, clearWall);
    onStart?.(length);
  }

  // dances on a stage as large as the box, again and again after a rest until stop(), and each time the camera
  // shows it in another way; the canvas is a child of the box, so it is shown inside a modal window and moves with it
  async function showInBox(box) {
    stop();
    const current = run, asked = performance.now();
    try { await load(); } catch { return; }
    if (current !== run) return; // stopped while loading
    const dance = () => {
      // measured at each dance: the size of the box depends on the screen
      const canvas = prepareStage(box.clientWidth, box.clientHeight);
      canvas.style.position = 'absolute';
      canvas.style.left = '0';
      canvas.style.top = -box.clientHeight * 0.02 + 'px';
      box.append(canvas);
      // every shot is shown once in a random order before any of them comes again
      if (!shots.length) shots = SHOTS.map((_, i) => i).sort(() => Math.random() - 0.5);
      if (shots.length > 1 && shots[shots.length - 1] === lastShot) shots.reverse();
      const shot = lastShot = shots.pop();
      const length = model ? model.duration : 5.4 / SPEED;
      // the camera moves instead of the canvas
      play((x, s) => film(shot, clamp(s / length), s), () => { timer = setTimeout(dance, LINE_PAUSE); });
    };
    // the time spent on loading is a part of the first rest
    timer = setTimeout(dance, Math.max(0, LINE_PAUSE - (performance.now() - asked)));
  }

  window.Dancer = { load: () => load().catch(() => {}), show, showInBox, stop };
})();
