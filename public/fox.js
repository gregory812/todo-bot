// A tiny 3D fox standing on the line of a task: dances and runs off when the task is done,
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
    camera = new T.PerspectiveCamera(24, 1.4, 1, 50);
    camera.position.set(0, 2.6, 8.6);
    camera.lookAt(0, 1.25, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x8a5a3c, 0.85));
    const sun = new T.DirectionalLight(0xffffff, 0.55);
    sun.position.set(3, 5, 4);
    scene.add(sun);

    const mat = (color) => new T.MeshLambertMaterial({ color });
    const orange = mat(0xf47b20), white = mat(0xfff4e6), dark = mat(0x3a2318);
    const ball = new T.SphereGeometry(1, 24, 18);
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
    mesh(fox, ball, orange, [0, 0.78, -0.1], [0.48, 0.46, 0.6]);
    mesh(fox, ball, white, [0, 0.7, 0.2], [0.33, 0.36, 0.36]);

    const head = group(fox, 0, 1.42, 0.25);
    mesh(head, ball, orange, [0, 0, 0], [0.68, 0.56, 0.54]);
    for (const x of [-0.3, 0.3]) mesh(head, ball, white, [x, -0.18, 0.28], [0.34, 0.24, 0.26]); // cheeks
    const snout = mesh(head, new T.ConeGeometry(0.24, 0.42, 20), white, [0, -0.14, 0.62]);
    snout.rotation.x = Math.PI / 2;
    mesh(head, ball, dark, [0, -0.12, 0.85], [0.09, 0.08, 0.08]);
    const eyes = [-0.27, 0.27].map((x) => mesh(head, ball, dark, [x, 0.07, 0.49], [0.09, 0.12, 0.07]));
    for (const x of [-0.25, 0.31]) mesh(head, ball, white, [x, 0.12, 0.56], [0.03, 0.03, 0.02]); // glints
    const ears = [-1, 1].map((side) => {
      const ear = group(head, side * 0.38, 0.38, -0.02);
      mesh(ear, new T.ConeGeometry(0.24, 0.6, 4), orange, [0, 0.24, 0]);
      mesh(ear, new T.ConeGeometry(0.13, 0.36, 4), dark, [0, 0.18, 0.11]);
      return ear;
    });

    const legs = [[-0.26, 0.22], [0.26, 0.22], [-0.28, -0.45], [0.28, -0.45]].map(([x, z]) => {
      const leg = group(fox, x, 0.55, z); // rotates around the hip
      mesh(leg, new T.CylinderGeometry(0.13, 0.11, 0.42, 12), orange, [0, -0.2, 0]);
      mesh(leg, ball, dark, [0, -0.45, 0.04], [0.14, 0.11, 0.17]);
      return leg;
    });

    const tail = group(fox, 0, 0.75, -0.6);
    [[0, 0.05, -0.16, 0.2], [0, 0.22, -0.38, 0.29], [0, 0.48, -0.52, 0.33], [0, 0.78, -0.55, 0.28]]
      .forEach(([x, y, z, r]) => mesh(tail, ball, orange, [x, y, z], [r, r, r]));
    mesh(tail, ball, white, [0, 1.05, -0.5], [0.2, 0.24, 0.2]);

    parts = { head, ears, eyes, legs, tail };
  }

  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => x * x * (3 - 2 * x);

  // pose at time s (seconds); returns how far the canvas has moved and its opacity
  function pose(happy, s) {
    const { head, ears, eyes, legs, tail } = parts;
    const leave = ease(clamp((s - (happy ? 1.8 : 1.1)) / 0.35)); // turns sideways before leaving
    const gait = happy ? 16 : 6;
    let turn = 0, hop = 0;
    if (happy) {
      const dance = clamp((s - 0.25) / 1.5);
      turn = ease(dance) * Math.PI * 4;
      hop = Math.abs(Math.sin(dance * Math.PI * 4)) * 0.32;
    }
    const droop = happy ? 0 : ease(clamp(s / 0.8));
    fox.rotation.y = turn + leave * Math.PI * 0.42;
    fox.position.y = hop + leave * Math.abs(Math.sin(s * gait)) * (happy ? 0.16 : 0.03);
    fox.scale.setScalar(happy ? ease(clamp(s / 0.25)) || 0.01 : 1);
    head.rotation.set(droop * 0.42, 0, happy ? Math.sin(s * 9) * 0.14 * (1 - leave) : droop * Math.sin(s * 2) * 0.1);
    head.position.y = 1.42 - droop * 0.2;
    ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * (0.18 + droop * 1.15); });
    eyes.forEach((eye) => { eye.scale.y = happy ? 0.12 : 0.1 - droop * 0.055; });
    legs.forEach((leg, i) => {
      const phase = i === 0 || i === 3 ? 0 : Math.PI;
      leg.rotation.x = Math.sin(s * gait + phase) * (happy ? 0.75 : 0.4) * leave;
    });
    tail.rotation.set(-droop * 1.25, 0, happy ? Math.sin(s * 18) * 0.45 : 0);
    const end = happy ? 2.8 : 3.6;
    const away = clamp((s - (happy ? 2 : 1.3)) / (happy ? 0.8 : 2.3));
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
    const height = Math.round(rect.height);
    const width = Math.round(height * 1.4);
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const canvas = renderer.domElement;
    canvas.dataset.mood = happy ? 'happy' : 'sad';
    canvas.style.left = rect.left + rect.width * 0.5 + 'px';
    canvas.style.top = rect.top + 'px';
    document.body.append(canvas);
    let start;
    const draw = (now) => {
      start ??= now;
      const state = pose(happy, (now - start) / 1000);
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
