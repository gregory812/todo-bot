// A small 3D fox on two legs standing on the line of a task: dances and runs off when the task is done,
// hangs its head and trudges away when the mark is removed. three.js is loaded only when the mascot is on.
(() => {
  const SRC = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  let loading, renderer, scene, camera, fox, parts, frame;

  function load() {
    loading ||= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SRC;
      s.onload = () => { build(); resolve(); };
      s.onerror = () => { loading = null; s.remove(); reject(new Error('three.js did not load')); };
      document.head.append(s);
    });
    return loading;
  }

  function build() {
    const T = window.THREE;
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 3));
    renderer.domElement.className = 'fox';
    renderer.domElement.setAttribute('aria-hidden', 'true');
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
    const orange = mat(0xf58a2e), white = mat(0xfff4e6), dark = mat(0x4a2b1c),
      rose = mat(0xd6336c), pink = mat(0xff8f8f), gold = mat(0xffd34d);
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

    fox = group(scene, 0, 0, 0);

    const hips = group(fox, 0, 0.86, 0);
    // a flared skirt with a white hem and dots
    const skirt = group(hips, 0, 0.14, 0);
    const cloth = mat(0xe64980);
    cloth.side = T.DoubleSide;
    mesh(skirt, new T.CylinderGeometry(0.2, 0.52, 0.56, 28, 1, true), cloth, [0, -0.28, 0]);
    mesh(skirt, new T.TorusGeometry(0.52, 0.035, 8, 40), white, [0, -0.56, 0]).rotation.x = Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, y = i % 2 ? -0.24 : -0.42, r = 0.2 - y * 0.571;
      mesh(skirt, ball, white, [Math.sin(a) * r, y, Math.cos(a) * r], [0.035, 0.035, 0.035]);
    }
    mesh(hips, new T.TorusGeometry(0.21, 0.04, 8, 28), gold, [0, 0.13, 0]).rotation.x = Math.PI / 2; // sash
    const chest = group(hips, 0, 0.1, 0); // bends and twists above the waist
    mesh(chest, ball, orange, [0, 0.24, 0], [0.27, 0.36, 0.21]);
    mesh(chest, ball, rose, [0, 0.19, 0.01], [0.285, 0.3, 0.23]); // bodice
    const collar = mesh(chest, new T.TorusGeometry(0.17, 0.045, 10, 28), white, [0, 0.52, 0]);
    collar.rotation.x = Math.PI / 2;
    mesh(chest, ball, gold, [0, 0.47, 0.22], [0.05, 0.05, 0.04]); // pendant

    const head = group(chest, 0, 0.55, 0);
    mesh(head, ball, orange, [0, 0.4, 0], [0.52, 0.44, 0.42]);
    for (const x of [-0.22, 0.22]) mesh(head, ball, white, [x, 0.27, 0.2], [0.27, 0.2, 0.22]); // cheeks
    mesh(head, ball, white, [0, 0.27, 0.38], [0.17, 0.12, 0.17]); // muzzle
    mesh(head, ball, dark, [0, 0.32, 0.55], [0.06, 0.045, 0.04]);
    const mouth = mesh(head, ball, dark, [0, 0.2, 0.52], [0.055, 0.03, 0.03]);
    for (const x of [-0.32, 0.32]) mesh(head, ball, pink, [x, 0.29, 0.355], [0.075, 0.045, 0.035]); // blush
    const eyes = [-0.19, 0.19].map((x) => {
      const eye = group(head, x, 0.47, 0.385);
      mesh(eye, ball, dark, [0, 0, 0], [0.085, 0.115, 0.055]);
      mesh(eye, ball, white, [0.025, 0.04, 0.05], [0.03, 0.035, 0.015]);
      mesh(eye, ball, white, [-0.028, -0.035, 0.05], [0.014, 0.014, 0.008]);
      for (const [dx, tilt] of [[0.065, -0.9], [0.09, -1.35]]) { // lashes at the outer corner
        const side = Math.sign(x);
        mesh(eye, new T.CylinderGeometry(0.008, 0.014, 0.09, 6), dark, [side * (dx + 0.015), 0.19 - dx, 0.03]).rotation.z = side * tilt;
      }
      return eye;
    });
    mesh(head, ball, orange, [0, 0.82, 0.08], [0.09, 0.14, 0.09]).rotation.z = -0.35; // tuft
    const ribbon = group(head, 0.27, 0.76, 0.27);
    ribbon.rotation.z = -0.35;
    for (const x of [-0.11, 0.11]) mesh(ribbon, ball, rose, [x, 0, 0], [0.12, 0.085, 0.06]).rotation.z = x * 3;
    mesh(ribbon, ball, gold, [0, 0, 0.04], [0.045, 0.045, 0.04]);
    const ears = [-1, 1].map((side) => {
      const ear = group(head, side * 0.3, 0.7, -0.02);
      mesh(ear, new T.ConeGeometry(0.18, 0.46, 16), orange, [0, 0.2, 0]);
      mesh(ear, new T.ConeGeometry(0.095, 0.28, 16), pink, [0, 0.16, 0.1]);
      mesh(ear, new T.ConeGeometry(0.075, 0.17, 16), dark, [0, 0.37, 0]);
      return ear;
    });

    // a limb of two bones with rounded joints, posed every frame by reach()
    const bone = (material, r1, r2) => {
      const g = group(fox, 0, 0, 0);
      mesh(g, new T.CylinderGeometry(r2, r1, 1, 14), material, [0, 0.5, 0]);
      return g;
    };
    const limb = (r, length, end, endScale, upperMat) => ({
      length, upper: bone(upperMat, r, r * 0.85), lower: bone(orange, r * 0.85, r * 0.7),
      joint: mesh(fox, ball, orange, [0, 0, 0], [r * 0.85, r * 0.85, r * 0.85]),
      top: mesh(fox, ball, upperMat, [0, 0, 0], [r, r, r]),
      end: mesh(fox, ball, end, [0, 0, 0], endScale),
    });
    const arms = [0, 1].map(() => limb(0.085, 0.34, dark, [0.095, 0.095, 0.085], orange));
    const legs = [0, 1].map(() => limb(0.095, 0.41, rose, [0.11, 0.075, 0.17], orange));

    // a chain of joints: each follows the one before with a delay, so the tail flows
    const tail = [];
    let link = group(hips, 0, 0, -0.16);
    [0.13, 0.19, 0.23, 0.22, 0.17, 0.1].forEach((r, i) => {
      mesh(link, ball, i > 3 ? white : orange, [0, 0, -0.09], [r, r, r * 1.3]);
      tail.push(link);
      link = group(link, 0, 0, -0.18);
    });

    parts = { skirt, hips, chest, head, mouth, ears, eyes, arms, legs, tail };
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
  function pose(happy, s) {
    const T = window.THREE, V = (p) => new T.Vector3(...p);
    const { skirt, hips, chest, head, mouth, ears, eyes, arms, legs, tail } = parts;
    const end = happy ? 5.4 : 4.2;
    const leave = happy ? span(s, 4.2, 4.6) : span(s, 1.5, 2.1); // turns sideways and walks off
    const droop = happy ? 0 : span(s, 0, 0.9);
    // happy: side steps with waves, then a spin with raised arms, then a bow
    const groove = happy ? span(s, 0.2, 0.7) * (1 - span(s, 3.25, 3.65)) : 0;
    const up = happy ? span(s, 1.9, 2.35) * (1 - span(s, 3.2, 3.6)) : 0;
    const spin = happy ? span(s, 2.2, 3.2) : 0;
    const bow = happy ? span(s, 3.5, 3.9) * (1 - span(s, 3.95, 4.3)) : 0;
    const beat = (s - 0.2) * Math.PI * 2 * 0.95; // one sway there and back is about a second
    const sway = Math.sin(beat) * groove;
    const bounce = Math.cos(beat * 2) * groove;
    const walk = s * (happy ? 9 : 4.6);

    fox.rotation.y = spin * Math.PI * 2 + leave * Math.PI * 0.45;
    fox.scale.setScalar(happy ? Math.max(0.01, span(s, 0, 0.35)) : 1);
    hips.position.set(sway * 0.17, 0.86 - 0.05 * bounce - 0.06 * droop - 0.06 * bow + leave * Math.abs(Math.sin(walk)) * 0.04, 0);
    hips.rotation.set(0, sway * 0.22, -sway * 0.13);
    chest.rotation.set(droop * 0.32 + bow * 0.75, -sway * 0.32, sway * 0.2);
    head.rotation.set(droop * 0.45 + bow * 0.15 - up * 0.12, Math.sin(beat - 0.6) * 0.18 * groove,
      -Math.sin(beat - 0.5) * 0.17 * groove + droop * Math.sin(s * 2.2) * 0.07);
    mouth.scale.set(happy ? 0.07 : 0.05, happy ? 0.045 : 0.012, 0.03);
    ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      ear.rotation.z = -side * (0.22 + droop * 1.05 + Math.sin(beat * 2 - 1) * 0.08 * groove);
    });
    const blink = 1 - 0.9 * Math.max(0, 1 - Math.abs((s % 1.7) - 1.2) / 0.08);
    eyes.forEach((eye) => { eye.scale.y = blink * (1 - droop * 0.4) * (1 - bow * 0.85); });
    tail.forEach((joint, i) => {
      joint.rotation.y = Math.sin(beat - i * 0.55) * (happy ? 0.24 : 0.05) * (i ? 1 : 1.6);
      joint.rotation.x = i ? (happy ? 0.2 : -0.04) : (happy ? 0.45 : -0.55 * droop);
    });

    // the skirt lags behind the hips and flies out in the spin
    const flare = 1 + 0.25 * Math.sin(Math.PI * spin) + 0.05 * Math.abs(bounce);
    skirt.scale.set(flare, 1 - (flare - 1) * 0.6, flare);
    skirt.rotation.z = Math.sin(beat - 0.9) * 0.12 * groove;

    fox.updateMatrixWorld(true);
    // a point given in the space of a body part, converted to the space of the fox
    const at = (part, p) => fox.worldToLocal(part.localToWorld(V(p)));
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
      hand = mix(hand, [side * 0.3, -0.24, 0.08 + leave * -Math.sin(walk + (i ? Math.PI : 0)) * 0.16], Math.max(droop, leave));
      reach(arm, at(chest, [side * 0.23, 0.42, 0]), at(chest, hand), V([side, -0.5, -0.45]));
    });

    const away = clamp((s - (happy ? 4.45 : 1.9)) / (happy ? 0.95 : 2.3));
    return { x: (happy ? away * away : away) * (happy ? 130 : 80), opacity: clamp((end - s) / 0.4), done: s >= end };
  }

  function stop() {
    cancelAnimationFrame(frame);
    renderer?.domElement.remove();
  }

  // shows the fox on the line of the row; rect is the row's position at the moment of the click
  async function show(rect, happy) {
    stop();
    const asked = performance.now();
    try { await load(); } catch { return; } // no WebGL or no network: simply no mascot
    if (performance.now() - asked > 1000) return; // too late to react to this click
    stop();
    const size = Math.round(rect.height); // never taller than the row, the paws stand on its bottom line
    renderer.setSize(size, size);
    const canvas = renderer.domElement;
    canvas.dataset.mood = happy ? 'happy' : 'sad';
    canvas.style.left = rect.left + rect.width * 0.5 - size / 4 + 'px';
    canvas.style.top = rect.bottom - size * 0.95 + 'px';
    document.body.append(canvas);
    let start;
    const draw = (now) => {
      start ??= now;
      const state = pose(happy, (now - start) / 1000 * SPEED);
      canvas.style.transform = `translateX(${state.x}px)`;
      canvas.style.opacity = state.opacity;
      renderer.render(scene, camera);
      if (state.done) stop();
      else frame = requestAnimationFrame(draw);
    };
    draw(performance.now());
  }

  window.Fox = { load: () => load().catch(() => {}), show, stop };
})();
