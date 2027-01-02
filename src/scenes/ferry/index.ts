import * as THREE from 'three';
import { Player } from '../../core/player';
import { footstep, plateStep, slide } from '../../audio/sfx';
import { fmNote, noiseBurst } from '../../audio/synth';
import { caption } from '../../ui/caption';
import { depthFirst } from '../shared/real';
import { bakeTop, build, figure, people } from './build';
import { BLOCKS, CABIN, DOOR, PANELS, SEA, SEAT, SOULS, START, TV, VENDING, WALL, YOURS, seatName, type Seat, type Thing } from './layout';
import { U, buildSky, mesh, sea } from './look';
import { ALL_FOUND, CLOCK, CLUES } from './clues';
import { Board, printSheet } from './prints';
import { Story, type StoryEvent } from './story';
import type { GameScene, SceneContext, SceneDef } from '../types';

/**
 * Night Ferry: an almost empty ship between two islands, some time after four.
 * Nine other passengers, one of them asleep in your seat. Nobody ever sees one
 * of them go. The windows still show them: take back what they left behind, and
 * they return. Until then it never gets to be 04:25: the clock goes back to 04:07,
 * and a knocking leads you to what explains it (clues.ts). The rules are in story.ts; this file turns them into a ship.
 */
const THINGS: Record<Thing, { still: string; name: string; note: string }> = {
  jacket: { still: 'STILL WARM', name: 'THE JACKET', note: 'IT IS STILL WARM. WHOSE IS IT?' },
  cup: { still: 'STILL STEAMING', name: 'THE CUP', note: 'IT IS STILL HOT. WHOSE IS IT?' },
  phone: { still: 'THE CALL IS STILL CONNECTED', name: 'THE PHONE', note: 'SOMEBODY IS BREATHING ON THE LINE' },
  smoke: { still: 'STILL LIT', name: 'THE CIGARETTE', note: 'STILL LIT. IT HAS NOT BURNED DOWN' },
  can: { still: 'UNOPENED', name: 'THE CAN', note: 'UNOPENED. WHOSE IS IT?' },
};
/** The lamp over each passenger's seat in the glass, and over yours. */
const lampOver = (s: Seat) => PANELS.reduce((best, p, i) => (Math.hypot(p.x - s.x, p.z - s.z) < Math.hypot(PANELS[best].x - s.x, PANELS[best].z - s.z) ? i : best), 0);
const LAMPS = SOULS.map((s) => lampOver(s.glass)), MY_LAMP = lampOver(YOURS);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const ferry: SceneDef = {
  id: 'ferry',
  name: 'Night Ferry',
  blurb: "Settle in for a quiet night crossing, if you can work out who's missing and why it's 04:07 again.",
  effects: { pixels: 0, tv: 0, sfx: 0.8 },
  create(ctx: SceneContext): GameScene {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 5000);
    U.tPrint.value ??= printSheet();
    const board = new Board();
    U.tLive.value = board.texture;
    const { world, still, furniture, panes, doors } = build(), souls = people(), stranger = figure();
    const story = new Story(souls.map((s) => !!s.left), SOULS.findIndex((s) => s.left === 'smoke'));
    const first = [...still, ...furniture].map(depthFirst);
    const water = mesh(new THREE.RingGeometry(0.5, 4200, 96, 60).rotateX(-Math.PI / 2), sea);
    // finer rings near the ship
    const wp = water.geometry.getAttribute('position'); for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), z = wp.getZ(i), r = Math.hypot(x, z), q = (r / 4200) ** 3; wp.setX(i, x * q); wp.setZ(i, z * q); }
    water.position.y = SEA;
    const outside = [water, buildSky()], room = new THREE.Group();
    room.add(...still, ...furniture, ...doors.map((d) => d.mesh), ...souls.flatMap((s) => [s.now.body, s.glass.body, ...(s.left ? [s.left] : [])]), stranger.body);
    panes.renderOrder = 4;
    scene.add(room, panes, ...first, ...outside);
    [...furniture, ...souls.map((s) => s.now.body)].forEach((o) => o.traverse((q) => q.layers.enable(1)));

    // the windows show the room: draw it once more, mirrored
    const mirrors = [-1, 1].map((side) => {
      const t = new THREE.WebGLRenderTarget(2, 2, { samples: 0 }), cam = new THREE.PerspectiveCamera();
      cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
      cam.layers.enable(2); // those who are only in the glass
      return { side, t, cam, flip: new THREE.Matrix4().makeTranslation(side * 2 * (CABIN.w + 0.07), 0, 0).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)) };
    });
    U.tMirrorL.value = mirrors[0].t.texture;
    U.tMirrorR.value = mirrors[1].t.texture;
    const size = new THREE.Vector2(), ahead = new THREE.Vector3();
    const reflect = () => {
      const r = ctx.renderer;
      r.getDrawingBufferSize(size);
      const h = haunted() ? Math.min(900, size.y) : Math.min(540, Math.round(size.y / 2)), w = Math.round(h * camera.aspect);
      camera.updateMatrixWorld();
      camera.getWorldDirection(ahead);
      const was = r.getRenderTarget(), lamps = U.uPanel.value, real = [U.uVend.value, U.uChannel.value] as const, tv = U.uTv.value.clone();
      // in there the lights never went out
      if (haunted() && black <= 0) { U.uPanel.value = LIT; U.uVend.value = 1; U.uChannel.value = 0; U.uTv.value.set(0.42, 0.38, 0.36); }
      [...first, ...outside, panes].forEach((o) => { o.visible = false; });
      for (const m of mirrors) {
        if (ahead.x * m.side < -0.78) continue; // that wall is behind us
        m.t.setSize(w, h);
        m.cam.projectionMatrix.copy(camera.projectionMatrix);
        m.cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        m.cam.matrixWorld.multiplyMatrices(m.flip, camera.matrixWorld);
        m.cam.matrixWorldInverse.copy(m.cam.matrixWorld).invert();
        U.uFlip.value = m.side;
        faces(m.side);
        r.setRenderTarget(m.t);
        r.clear();
        r.render(scene, m.cam);
      }
      U.uFlip.value = 0;
      U.uPanel.value = lamps; [U.uVend.value, U.uChannel.value] = real; U.uTv.value.copy(tv);
      faces(0);
      r.setRenderTarget(was);
      [...first, ...outside, panes].forEach((o) => { o.visible = true; });
    };
    panes.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) U.uScreen.value.set(t.width, t.height); else r.getDrawingBufferSize(U.uScreen.value); };

    const player = new Player(camera, world, { walk: 2.1, sprint: 3.7, jump: 0, eye: 1.62 });
    const LIT = PANELS.map(() => 1), centre = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), stare = souls.map(() => 0);
    let seat: Seat | null = null, satFor = 0, sink = 0, note = '', noteT = 0, told = 0, sold = 0, tries = 0, roll = 0, canV = 0;
    let black = 0, lampsOut = 0, ending = false, stepsT = 0, ajarDoor = -1, keepOpen = -1, extra = 0, now = 0, clock = 0, loops = 0, landed = 0, seenDeck = false;
    const found = new Set<number>();
    const clue = () => CLUES.findIndex((c, i) => { if (found.has(i) || inside() !== (Math.abs(c.x) < CABIN.w && c.z < CABIN.z1)) return false; const dx = c.x - player.pos.x, dz = c.z - player.pos.z, d = Math.hypot(dx, dz); camera.getWorldDirection(ahead); return d < c.reach && (dx * ahead.x + dz * ahead.z) / (d * (Math.hypot(ahead.x, ahead.z) || 1) + 1e-6) > 0.55; });
    /** The nearest thing you have not looked at: the knocking comes from there. */
    const lure = () => {
      let best = Infinity, side = 0;
      CLUES.forEach((c, i) => { const dx = c.x - player.pos.x, dz = c.z - player.pos.z, d = Math.hypot(dx, dz); if (!found.has(i) && d < best) { best = d; side = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / (d + 1e-6); } });
      return { side, close: 1 / (1 + 0.02 * best * best) };
    };
    /** The windows show those who are missing. */
    const haunted = () => story.stage === 'glass' || story.stage === 'home';
    const say = (s: string, seconds = 4) => { note = s; noteT = seconds; };
    player.onStep = () => (inside() ? footstep(ctx.audio, true) : plateStep(ctx.audio));
    const inside = () => Math.abs(player.pos.x) < CABIN.w + WALL / 2 && player.pos.z < CABIN.z1;
    const canAt = SOULS.findIndex((s) => s.left === 'can'), can = souls[canAt].left!;
    const live = () => { const c = ctx.audio.ctx; return c && c.state === 'running' ? c : null; };

    /** Looking at it, or near enough to notice: then nothing happens. */
    const noticed = (x: number, z: number) => {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 3.2) return true;
      camera.getWorldDirection(ahead);
      const l = Math.hypot(ahead.x, ahead.z) || 1;
      // the windows are mirrors, so this is a wide look
      return (dx * ahead.x + dz * ahead.z) / (d * l) > 0.12;
    };
    const clearly = (x: number, z: number) => {
      const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
      camera.getWorldDirection(ahead);
      return d < 17 && (dx * ahead.x + dz * ahead.z) / (d * (Math.hypot(ahead.x, ahead.z) || 1) + 1e-6) > 0.82;
    };
    /** Everybody and everything to where the story has them. */
    const settle = () => {
      souls.forEach((s, i) => {
        const w = story.where[i], back = w === 'back';
        s.now.body.visible = w === 'here';
        s.glass.body.visible = back || haunted();
        s.glass.body.traverse((o) => { o.layers.mask = back ? 3 : 4; });
        if (s.left) s.left.visible = story.lying(i) || story.held === i || w === 'settled';
      });
      bakeTop(ctx.renderer, scene);
    };
    /** Turns the heads: side 0 for the room itself, -1 or 1 for the window on that side, where their eyes must meet yours in the glass. */
    const faces = (side: number) => {
      const tx = side ? side * 2 * (CABIN.w + 0.07) - player.pos.x : player.pos.x, tz = player.pos.z;
      souls.forEach((s, i) => {
        for (const [p, at] of [[s.now, s.soul], [s.glass, s.soul.glass]] as const) {
          if (!p.body.visible) continue;
          const to = Math.max(-1.45, Math.min(1.45, wrap(Math.atan2(at.x - tx, at.z - tz) - p.body.rotation.y)));
          const idle = s.soul.pose === 'sleep' ? 0 : 0.16 * Math.sin(now * 0.23 + i * 2.1) * Math.max(0, Math.sin(now * 0.11 + i));
          p.head.rotation.y = idle * (1 - stare[i]) + to * stare[i];
        }
      });
    };
    const on = (s: Seat, x: number, z: number) => Math.hypot(s.x - x, s.z - z) < 0.3;
    /** The seat you are standing at, if nobody and nothing is on it. */
    const freeSeat = (): Seat | null => {
      let best: Seat | null = null, bd = 0.95;
      for (const b of BLOCKS) for (let i = 0; i < b.n; i++) for (let r = 0; r < SEAT.rows; r++) {
        const x = b.x + (i + 0.5) * SEAT.pitch, z = SEAT.first + r * SEAT.row, d = Math.hypot(player.pos.x - x, player.pos.z - (z - 0.3));
        if (d < bd && !souls.some((s, k) => { const w = story.where[k]; return w === 'here' ? on(s.soul, x, z) : w === 'gone' ? story.lying(k) && on(s.soul, x, z) : on(s.soul.glass, x, z); })) { bd = d; best = { x, z }; }
      }
      return best;
    };
    /** What you hold belongs to whoever the glass shows here, give or take a seat. */
    const ownerAt = (s: Seat) => souls.findIndex((q) => Math.abs(q.soul.glass.x - s.x) < 0.6 && Math.abs(q.soul.glass.z - s.z) < 0.3 && q.soul.left && story.held === souls.indexOf(q));
    /** Steps on the deck above, from one side of the ship to the other. */
    const overhead = () => {
      const c = live();
      if (!c) return;
      const way = Math.random() < 0.5 ? 1 : -1;
      for (let i = 0; i < 11; i++) {
        const t = c.currentTime + 0.1 + i * 0.62 + Math.random() * 0.05, p = c.createStereoPanner(), v = 1 - Math.abs(i - 5) / 9;
        p.pan.value = way * (i - 5) / 6; p.connect(ctx.audio.sfxBus); p.connect(ctx.audio.sfxWet);
        noiseBurst(c, p, ctx.audio.white, t, 0.16, 0.5 * v, 'lowpass', 190, 60, 1.2);
        fmNote(c, p, t, 84, 0.05 * v, { ratio: 2.76, index: 0.8, decay: 0.3 });
        window.setTimeout(() => p.disconnect(), (t - c.currentTime + 2) * 1000);
      }
    };
    const happen = (e: StoryEvent) => {
      if (e.type === 'blackout') { black = 1.8; const c = live(); if (c) noiseBurst(c, ctx.audio.sfxWet, ctx.audio.white, c.currentTime, 0.3, 0.7, 'lowpass', 300, 50, 1); }
      else if (e.type === 'steps') stepsT = 5;
      else if (e.type === 'door') { ajarDoor = 0; extra = 1; }
      else if (e.type === 'figure') { ajarDoor = 1; extra = 1; stranger.body.visible = true; }
      settle();
    };
    const nearDoor = () => doors.find((d) => Math.abs(player.pos.x - d.side * CABIN.w) < 1.3 && Math.abs(player.pos.z - DOOR.z) < 1.1);
    const machine = () => (U.uVend.value > 0.5 && inside() && player.pos.z > CABIN.z1 - 2 ? VENDING.find((v) => Math.abs(player.pos.x - v.x) < 0.6) : undefined);
    const near = (o: THREE.Object3D, r: number) => Math.hypot(player.pos.x - o.position.x, player.pos.z - o.position.z) < r;
    const relic = () => souls.findIndex((s, i) => story.lying(i) && near(s.left!, 1.0));
    const someone = () => souls.find((s, i) => (story.where[i] === 'here' && s.soul.pose !== 'stand' && near(s.now.body, 1.0)) || (story.where[i] === 'back' && near(s.glass.body, 0.8)));
    const stand = () => { seat = null; satFor = 0; };

    return {
      scene, camera, player,
      get goal() {
        const s = story.stage, mine = seatName(YOURS), time = `04:${String(Math.min(CLOCK.last, CLOCK.from + Math.floor(clock / CLOCK.minute))).padStart(2, '0')}`;
        if (s === 'done') return seenDeck ? '' : 'Go out on deck and look at the light';
        if (s === 'home') return `Everybody is back. Take your seat, ${mine}`;
        if (s === 'glass') return `Nobody lands until everybody is back  ·  ${story.placed} of ${SOULS.filter((q) => q.left).length}`;
        // it is always nearly there
        if (s === 'alone') return `${time}  ·  Where is everyone?`;
        return loops || found.size ? `${time}  ·  Find out why you never land  ·  ${found.size} of ${CLUES.length}` : `${time}  ·  You land at 04:25. Your seat is ${mine}`;
      },
      hint: 'WASD WALK  ·  SHIFT HURRY  ·  E USE, SIT DOWN, PICK UP',
      post: { grain: 0.5, fringe: 0, vignette: 0.42, tv: 0, bloom: 0.38 },
      music: 'ferry',
      debug: {
        world, souls, doors, story, stranger, get inside() { return inside(); }, get seat() { return seat; }, get extra() { return extra; },
        /** Move the ship's clock, or the landing, on by some seconds. */
        tickClock(s: number) { clock += s; }, tickLand(s: number) { landed += s; },
        /** Runs the story on as if you looked away all the time. */
        skip(s: number) { for (let t = 0; t < s; t += 0.5) story.tick(0.5, { noticed: () => false, seen: () => true, inside: true }).forEach(happen); },
        teleport(x: number, z: number, yaw: number, pitch = 0) { stand(); player.spawn(new THREE.Vector3(x, -50, z), new THREE.Vector3(x - Math.sin(yaw), 0, z - Math.cos(yaw)), pitch); },
      },
      enter() {
        sold = noteT = roll = canV = sink = black = lampsOut = stepsT = extra = 0;
        ajarDoor = keepOpen = -1;
        clock = loops = landed = U.uNear.value = 0; seenDeck = false; found.clear(); caption('');
        ending = false;
        note = '';
        stand();
        story.reset();
        stare.fill(0);
        stranger.body.visible = false;
        souls.forEach((s) => { s.left?.position.set(s.soul.x, 0, s.soul.z); s.left?.rotation.set(0, s.soul.left === 'can' ? 0 : s.soul.yaw, 0); s.left?.scale.setScalar(1); });
        doors.forEach((d) => { d.open = d.want = d.since = 0; d.solid.off = false; });
        U.uPanel.value.fill(1);
        U.uVend.value = 1;
        U.uChannel.value = U.uGlass.value = 0;
        U.uBulk.value = 1;
        settle();
        player.spawn(new THREE.Vector3(START.x, -50, START.z), new THREE.Vector3(START.x - 2.6, 0, START.z + 14), -0.06);
      },
      prompt() {
        if (noteT > 0) return note;
        if (seat) return satFor < 5 && !ending ? '[W] STAND UP' : '';
        const d = nearDoor();
        if (d) return d.want ? '' : inside() ? '[E] OUT ON DECK' : '[E] GO INSIDE';
        const m = machine();
        if (m) return U.uVend.value < 0.5 ? '' : '[E] SOMETHING HOT';
        const free = inside() ? freeSeat() : null;
        if (story.held !== null) return free ? `[E] PUT IT HERE  ·  ${seatName(free)}` : '';
        const r = relic();
        if (r >= 0) { const t = THINGS[SOULS[r].left!]; return story.stage === 'glass' ? `[E] TAKE ${t.name}` : t.still; }
        const s = someone();
        if (s) return on(s.soul, YOURS.x, YOURS.z) && s.now.body.visible ? '[E] WAKE THEM  ·  THEY ARE IN YOUR SEAT' : s.soul.pose === 'sleep' ? '[E] WAKE THEM' : '';
        if (clue() >= 0) return '[E] LOOK CLOSER';
        return free ? `[E] SIT DOWN  ·  ${seatName(free)}` : '';
      },
      update(dt, t, active) {
        now = t;
        if (seat) satFor += dt;
        noteT = Math.max(0, noteT - dt);
        // the ship leans slowly; the engine is in everything
        const lean = 0.013 * Math.sin(t * 0.43) + 0.006 * Math.sin(t * 0.71 + 1), pitch = 0.006 * Math.sin(t * 0.31 + 2);
        U.uLean.value.set(lean, pitch);
        if (seat) { player.pos.set(seat.x, 0, seat.z); player.vel.set(0, 0, 0); }
        player.update(dt, active);
        if (seat) { player.pos.set(seat.x, 0, seat.z); player.vel.set(0, 0, 0); camera.position.set(seat.x, 1.62, seat.z); }
        sink += ((seat ? 1 : 0) - sink) * (1 - Math.exp(-5 * dt));
        const throb = 0.75 + 0.25 * Math.sin(t * 2.1), buzz = seat ? 1.6 : 1;
        camera.position.y += -0.47 * sink + 0.0011 * buzz * throb * Math.sin(t * 71);
        camera.position.x += 0.0007 * buzz * throb * Math.sin(t * 83 + 1);
        camera.rotation.z += lean * 0.32 + 0.0003 * Math.sin(t * 77);

        for (const d of doors) {
          d.since += dt;
          if (d.want && d !== doors[keepOpen] && d.since > 4 && !(Math.abs(player.pos.x - d.side * CABIN.w) < 1.0 && Math.abs(player.pos.z - DOOR.z) < 1.0)) { d.want = 0; d.since = 0; slide(ctx.audio, 0.9); }
          d.open += Math.max(-dt / 0.9, Math.min(dt / 0.9, d.want - d.open));
          d.solid.off = d.open > 0.6;
          d.mesh.position.z = DOOR.z + (DOOR.half * 2 + 0.08) * d.open * d.open * (3 - 2 * d.open);
        }

        // one by one, and only behind your back
        if (active && !ending) {
          const at = (i: number): Seat => (story.where[i] === 'here' ? SOULS[i] : SOULS[i].glass);
          story.tick(dt, {
            inside: inside(),
            noticed: (i) => noticed(at(i).x, at(i).z),
            seen: (i) => story.where[i] === 'here' && inside() === (SOULS[i].pose !== 'rail') && clearly(SOULS[i].x, SOULS[i].z),
          }).forEach(happen);
          black = Math.max(0, black - dt);
          // one minute before it lands, it is 04:07 again
          if (story.stage !== 'home' && story.stage !== 'done' && (clock += dt) > (CLOCK.last - CLOCK.from + 1) * CLOCK.minute) {
            clock = 0; loops++; black = Math.max(black, 1.1); ctx.audio.trigger('ferry-again');
            caption(['04:24. And then it is 04:07.', 'The clock goes back again. Nobody else looks up.', '04:07. You have heard that cough before.', '04:07.'][Math.min(3, loops - 1)], 6);
          }
          if (stepsT > 0 && inside() && (stepsT -= dt) <= 0) { overhead(); if (story.stage === 'glass') stepsT = 45 + Math.random() * 25; }
          // a door opens, but not while you stand at it
          const q = doors[ajarDoor];
          if (q && inside() && Math.hypot(player.pos.x - q.side * CABIN.w, player.pos.z - DOOR.z) > 4) { q.want = 1; q.since = 0; slide(ctx.audio, 0.9); if (ajarDoor === 1) keepOpen = 1; ajarDoor = -1; }
          if (!inside()) keepOpen = -1;
          // come near, and the lamps on deck fail for a moment
          if (stranger.body.visible) {
            if (lampsOut > 0) { if ((lampsOut -= dt) < 0.4) { stranger.body.visible = false; extra = 0; } }
            else if (!inside() && near(stranger.body, 7)) lampsOut = 1.1;
          } else lampsOut = Math.max(0, lampsOut - dt);
        }
        U.uBulk.value = lampsOut > 0 ? 0 : 1;

        // who looks at you: the owner of what you hold; otherwise, later on, everybody in the glass
        souls.forEach((s, i) => {
          const w = story.where[i], ghost = haunted() && (w === 'gone' || w === 'settled');
          const want = ghost ? (story.held !== null ? +(story.held === i) : +(story.placed >= 2)) : w === 'here' && s.soul.pose === 'sit' && near(s.now.body, 3.5) ? 0.45 : 0;
          stare[i] += (want - stare[i]) * (1 - Math.exp(-(ghost ? 0.9 : 1.4) * dt));
          const breath = 1 + 0.0035 * Math.sin(t * (s.soul.pose === 'sleep' ? 1.3 : 1.7) + i * 1.9);
          s.now.body.scale.y = s.glass.body.scale.y = breath;
        });
        stranger.head.rotation.y = Math.max(-1.3, Math.min(1.3, wrap(Math.atan2(stranger.body.position.x - player.pos.x, stranger.body.position.z - player.pos.z) - stranger.body.rotation.y)));

        // what you carry hangs in front of you, in the glass as well
        if (story.held !== null) {
          const m = souls[story.held].left!, big = SOULS[story.held].left === 'jacket';
          m.scale.setScalar(big ? 0.55 : 1);
          m.geometry.boundingBox!.getCenter(centre).multiplyScalar(-m.scale.x);
          m.rotation.set(0, player.yaw, 0);
          turn.setFromAxisAngle(UP, player.yaw);
          centre.applyQuaternion(turn).add(camera.position).add(ahead.set(0.27, big ? -0.36 : -0.25, -0.62).applyQuaternion(camera.quaternion));
          m.position.copy(centre);
        }

        // an unopened can rolls with the ship
        if (story.lying(canAt)) {
          const p = can.position;
          canV += (-lean * 7 - canV * 0.7) * dt;
          p.x += canV * dt;
          if (p.x < -3.6 || p.x > 1.2) { p.x = Math.max(-3.6, Math.min(1.2, p.x)); if (Math.abs(canV) > 0.05 && inside()) { const c = live(); if (c) fmNote(c, ctx.audio.sfxWet, c.currentTime, 1400, 0.03, { ratio: 2.76, index: 1, decay: 0.15 }); } canV *= -0.25; }
          roll += canV * dt;
          can.rotation.z = -roll / 0.033;
        }

        // the building services of a tired ship
        const P = U.uPanel.value, gone = story.where.length - story.present, alone = story.stage === 'alone';
        P.fill(1);
        const stutter = (s: number) => (Math.sin(t * 37 + s) + Math.sin(t * 23.7 + s * 3) > 0.9 ? 0.25 : 1);
        U.uVend.value = 1;
        U.uChannel.value = haunted() ? 2 : story.stage === 'done' || gone < 4 ? 0 : 1;
        if (haunted()) {
          // dark, except over your seat and over those who are back
          P.fill(0);
          P[7] = 0.35 * stutter(3);
          P[MY_LAMP] = 0.55;
          souls.forEach((s, i) => { if (s.left && (story.where[i] === 'back' || story.where[i] === 'settled')) P[LAMPS[i]] = 1; });
          if (story.held !== null) P[LAMPS[story.held]] = 0.7 * (Math.sin(t * 2.2) > -0.3 ? stutter(5) : 0.08);
          if (story.stage === 'home') P.fill(1);
          U.uVend.value = story.stage === 'home' ? 1 : 0;
        } else if (story.stage !== 'done') {
          if (Math.sin(t * 0.37) > 0.80) P[7] = stutter(2);
          if (gone >= 5) P[0] = 0.06 + 0.05 * (Math.sin(t * 19) > 0.7 ? 1 : 0);
          if (gone >= 7) P[9] = 0;
          if (alone) P[4] = Math.sin(t * 0.9) > 0.2 ? stutter(5) : 0;
        }
        if (black > 0) { P.fill(0); U.uVend.value = 0; U.uChannel.value = 3; }
        U.uGlass.value = haunted() ? 1 : 0;
        const g = 0.8 + 0.2 * Math.sin(Math.floor(t / 7) * 12.9);
        const ch = U.uChannel.value;
        U.uTv.value.set(...(ch === 0 ? [0.42 * g, 0.38, 0.36 / g] : ch === 1 ? [0.10, 0.20, 0.32] : ch === 2 ? [0.36, 0.36, 0.38] : [0, 0, 0]) as [number, number, number]).multiplyScalar(ch === 2 ? 0.85 + 0.15 * Math.sin(t * 50) : 0.95 + 0.05 * Math.sin(t * 9));
        // the clock stops when something is wrong
        const still = story.stage === 'done';
        if (still && active) {
          const was = landed; landed += dt;
          if (was < 6 && landed >= 6) caption('04:25.', 4);
          if (!inside()) seenDeck = true;
        }
        U.uNear.value = still ? THREE.MathUtils.smoothstep(landed, 4, 95) : 0;
        board.show(still ? 25 + Math.floor(landed / 60) : Math.min(CLOCK.last, CLOCK.from + Math.floor(clock / CLOCK.minute)), 1 + story.present + extra);
        U.uTime.value = t;
        U.uMirror.value = inside() ? 1 : 0;
        if (inside()) reflect(); else faces(0);

        if (active && (t - told > 0.25 || black > 1.6)) {
          told = t;
          const x = player.pos.x, z = player.pos.z, ajar = Math.max(...doors.map((d) => d.open / (1 + 0.3 * Math.hypot(x - d.side * CABIN.w, z - DOOR.z))));
          ctx.audio.trigger('ferry', { out: inside() ? ajar * 0.7 : 1, tv: 1 / (1 + 0.10 * Math.hypot(x - TV.x, z - TV.z) ** 2), vend: U.uVend.value / (1 + 0.25 * Math.hypot(x + 2, z - CABIN.z1) ** 2), channel: U.uChannel.value, few: gone / story.where.length, dark: +(black > 0), done: +(story.stage === 'done' || story.stage === 'home'), ...lure() });
        }
      },
      onKey(code) {
        if (ending) return;
        if (seat) { if (['KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) { player.pos.set(seat.x, 0, seat.z - 0.56); stand(); } return; }
        if (code !== 'KeyE') return;
        const d = nearDoor(), m = machine(), c = live();
        if (d) { if (!d.want) { d.want = 1; d.since = 0; slide(ctx.audio, 0.9); } }
        else if (m) {
          const two = story.stage === 'alone';
          say(two ? 'IT GIVES YOU TWO' : sold ? 'SOLD OUT' : 'IT TASTES OF THE CUP'); sold++;
          if (c) { fmNote(c, ctx.audio.sfxBus, c.currentTime, 1760, 0.05, { ratio: 1, index: 0.4, decay: 0.12 }); for (const q of two ? [0.7, 1.5] : [0.7]) { noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime + q, 0.22, 0.5, 'lowpass', 420, 90, 1); noiseBurst(c, ctx.audio.sfxWet, ctx.audio.white, c.currentTime + q + 0.05, 0.1, 0.12, 'bandpass', 1900, 900, 3); } }
          return;
        }
        if (d) return;
        const free = inside() ? freeSeat() : null, r = relic();
        const thump = () => { if (c) noiseBurst(c, ctx.audio.sfxBus, ctx.audio.white, c.currentTime, 0.14, 0.12, 'lowpass', 600, 140, 1); };
        if (story.held !== null) {
          if (!free) return;
          const i = ownerAt(free), g = story.give(i);
          if (!g.ok) { say('NOT THEIRS', 2); return; }
          const s = souls[i], m = s.left!;
          m.scale.setScalar(1);
          m.rotation.set(0, 0, 0);
          // small things lie on the seat itself
          m.geometry.boundingBox!.getCenter(centre);
          if (s.soul.left === 'can' || s.soul.left === 'smoke') m.position.set(s.soul.glass.x - centre.x, 0.45 - m.geometry.boundingBox!.min.y, s.soul.glass.z - 0.05 - centre.z); else m.position.set(s.soul.glass.x, 0, s.soul.glass.z);
          thump();
          settle();
          g.events.forEach(happen);
          if (story.stage === 'home') say(`THAT WAS THE LAST ONE. YOUR SEAT IS ${seatName(YOURS)}`, 6);
        } else if (r >= 0) {
          if (story.take(r)) { thump(); say(THINGS[SOULS[r].left!].note, 5); settle(); }
        } else if (someone()) {
          if (someone()!.soul.pose === 'sleep') say(on(someone()!.soul, YOURS.x, YOURS.z) ? ['THEY DO NOT WAKE. SIT SOMEWHERE ELSE FOR NOW', 'STILL NOTHING. LOOK AROUND, AND COME BACK LATER'][tries++ % 2] : 'THEY DO NOT WAKE. LET THEM SLEEP', 4);
        } else if (clue() >= 0) {
          const c = clue(); found.add(c); thump(); caption(CLUES[c].text, 9);
          if (found.size === CLUES.length) window.setTimeout(() => { if (found.size === CLUES.length) caption(ALL_FOUND, 9); }, 9500);
        } else if (free) {
          seat = free;
          satFor = 0;
          thump();
          if (!on(free, YOURS.x, YOURS.z)) return;
          const s = story.sit();
          if (s === 'early' && story.stage === 'glass') say('YOUR SEAT. THE OTHERS ARE STILL MISSING', 5);
          else if (s === 'end') {
            ending = true;
            // you close your eyes, and it is an ordinary crossing
            window.setTimeout(() => { if (ending) ctx.fade(() => {
              if (!ending) return;
              story.finish(); ending = false; extra = 0; stare.fill(0); stranger.body.visible = false; satFor = 0;
              settle();
            }, 2.2); }, 2500);
          }
        }
      },
    };
  },
};
