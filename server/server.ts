// Online ride: one road, up to 20 riders. The server owns the traffic and decides bike against bike.
// Usage: bun server/server.ts   (PORT to change, HOST=127.0.0.1 to keep it on this machine)
import { networkInterfaces } from 'node:os';
import { join, sep } from 'node:path';
import { newVolleyPlayer, volleyMessage, volleyClose, type VolleyPlayer } from './volley';

const MAX_RIDERS = 20, TICK = 1 / 30, LANES = [-4.5, -1.5, 1.5, 4.5];
const PORT = Number(process.env.PORT) || 4790, HOST = process.env.HOST || '0.0.0.0';
// half length and cruising speed, matching the vehicles in src/scripts/games/traffic.js
const KINDS = { car: { half: 2.2, cruise: [15, 20] }, suv: { half: 2.15, cruise: [14, 19] }, pickup: { half: 2.55, cruise: [14, 19] }, truck: { half: 3.2, cruise: [11, 14] } } as const;
type Kind = keyof typeof KINDS;
type Car = { id: number; kind: Kind; color: number; lane: number; x: number; d: number; v: number; cruise: number; brake: number; blink: number; wait: number; change: { from: number; t: number } | null; braking: boolean };
type Rider = { id: number; name: string; x: number; d: number; v: number; lift: number; lean: number; alive: boolean; shield: number; bumped: number; ts: number };
type Socket = import('bun').ServerWebSocket<Rider>;

const riders = new Set<Socket>(), cars: Car[] = [];
let nextRider = 1, nextCar = 1;
const pick = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
const lanesOf = (c: Car) => (c.change ? [c.lane, c.change.from] : [c.lane]);
const gap = (a: Car, b: Car) => Math.abs(a.d - b.d) - KINDS[a.kind].half - KINDS[b.kind].half;
const clear = (car: Car, lane: number, room: number) => cars.every(o => o === car || !lanesOf(o).includes(lane) || gap(car, o) > room);
const lanesBusy = (d: number, extra: number[]) => new Set([...cars.filter(o => Math.abs(o.d - d) < 10).flatMap(lanesOf), ...extra]).size;
const alive = () => [...riders].map(s => s.data).filter(r => r.alive);

function addCar(d: number, lane: number) {
  const kind = (['car', 'suv', 'pickup', 'truck'] as Kind[])[Math.random() * 4 | 0], cruise = pick(...(KINDS[kind].cruise as readonly [number, number]));
  const car: Car = { id: nextCar++, kind, color: Math.random() * 7 | 0, lane, x: LANES[lane], d, v: cruise, cruise, brake: 0, braking: false, blink: 0, wait: 0, change: null };
  // room to the neighbours, and never a wall across all four lanes
  if (!clear(car, lane, 14) || lanesBusy(d, [lane]) > 2) return;
  cars.push(car);
}

function drive(dt: number) {
  const people = alive();
  for (const c of cars) {
    let leader: Car | null = null;
    for (const o of cars) if (o !== c && o.d > c.d && o.d - c.d < 80 && lanesOf(o).some(l => lanesOf(c).includes(l)) && (!leader || o.d < leader.d)) leader = o;
    const room = leader ? gap(c, leader) : 999, safe = 5 + c.v * .55;
    let goal = c.cruise;
    if (c.brake > 0) { c.brake -= dt; goal = 7; }
    if (leader && room < safe) goal = Math.min(goal, room < 3 ? Math.max(0, leader.v - 4) : leader.v);
    c.braking = c.brake > 0 || c.v - goal > .7;
    c.v += goal < c.v ? -Math.min(c.v - goal, (room < 3 ? 14 : 7) * dt) : Math.min(goal - c.v, 2.5 * dt);
    const ahead = people.some(r => c.d - r.d > 55 && c.d - r.d < 170);
    if (c.brake <= 0 && ahead && Math.random() < .045 * dt && lanesBusy(c.d, [c.lane]) < 3) c.brake = pick(1, 2.2);
    if (c.change) {
      const k = c.change; k.t = Math.min(1, k.t + dt / 1.3);
      c.x = LANES[k.from] + (LANES[c.lane] - LANES[k.from]) * k.t * k.t * (3 - 2 * k.t);
      if (k.t === 1) { c.change = null; c.blink = 0; }
    } else if (c.blink) {
      if ((c.wait -= dt) <= 0) {
        const lane = c.lane + c.blink;
        // never cut in right in front of anybody
        if (clear(c, lane, 6) && people.every(r => c.d - r.d > 28 || r.d - c.d > 6 || Math.abs(LANES[lane] - r.x) > 2)) { c.change = { from: c.lane, t: 0 }; c.lane = lane; } else c.blink = 0;
      }
    } else if (ahead && Math.random() < (leader && room < safe + 6 ? 1.2 : .07) * dt) {
      const side = Math.random() < .5 ? -1 : 1;
      const lane = [c.lane + side, c.lane - side].find(l => l >= 0 && l < 4 && clear(c, l, 9) && lanesBusy(c.d, [c.lane, l]) < 4);
      if (lane !== undefined) { c.blink = lane - c.lane; c.wait = 1.1; }
    }
    c.d += c.v * dt;
  }
  // keep every rider's stretch of road populated, forget what nobody can see
  const watching = [...riders].map(s => s.data); // the fallen still see the road
  for (let i = cars.length - 1; i >= 0; i--) if (!watching.some(r => cars[i].d - r.d > -60 && cars[i].d - r.d < 260)) cars.splice(i, 1);
  for (const r of people) {
    if (cars.length < 220 && cars.filter(c => c.d > r.d - 20 && c.d < r.d + 220).length < 14) addCar(r.d + pick(90, 220), Math.random() * 4 | 0);
    // a rider going slower than the traffic gets overtaken from behind, never in their own lane
    if (r.v < 13 && Math.random() < .7 * dt) { const lane = Math.random() * 4 | 0; if (Math.abs(LANES[lane] - r.x) > 2.4) addCar(r.d - 40, lane); }
  }
}

function spawn(socket: Socket) {
  const r = socket.data, others = alive().filter(o => o !== r);
  const ds = others.map(o => o.d).sort((a, b) => a - b), base = ds.length ? ds[ds.length >> 1] - 8 : 0;
  let x = LANES[2], d = base;
  for (let tries = 0; tries < 40; tries++) {
    x = LANES[Math.random() * 4 | 0]; d = base - (tries >> 2) * 5;
    if (others.every(o => Math.abs(o.x - x) > 1.5 || Math.abs(o.d - d) > 6)) break;
  }
  Object.assign(r, { x, d, v: 18, lift: 0, lean: 0, alive: true, shield: 3, bumped: 0, ts: 0 });
  // clear the cars around the new rider
  for (let i = cars.length - 1; i >= 0; i--) if (Math.abs(cars[i].d - d - 10) < 30 && Math.abs(cars[i].x - x) < 2) cars.splice(i, 1);
  socket.send(JSON.stringify({ t: 'spawn', x, d }));
}

function collide(dt: number) {
  const list = [...riders].filter(s => s.data.alive);
  for (const s of list) { s.data.shield -= dt; s.data.bumped -= dt; }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], p = a.data, q = b.data;
    if (!p.alive || !q.alive || p.shield > 0 || q.shield > 0) continue;
    if (Math.abs(p.x - q.x) > .8 || Math.abs(p.d - q.d) > 2.4) continue;
    if (Math.abs(p.v - q.v) > 8) {
      p.alive = q.alive = false;
      a.send(JSON.stringify({ t: 'hit', id: q.id, name: q.name })); b.send(JSON.stringify({ t: 'hit', id: p.id, name: p.name }));
    } else if (p.bumped <= 0 && q.bumped <= 0) {
      p.bumped = q.bumped = .4;
      const side = Math.sign(p.x - q.x) || 1, front = p.d >= q.d ? 1 : -1;
      a.send(JSON.stringify({ t: 'bump', side, push: front })); b.send(JSON.stringify({ t: 'bump', side: -side, push: -front }));
    }
  }
}

function broadcast() {
  const everyone = [...riders].map(s => s.data), round = (n: number) => Math.round(n * 100) / 100;
  for (const socket of riders) {
    const me = socket.data;
    socket.send(JSON.stringify({
      t: 'world', time: Math.round(performance.now()), count: riders.size,
      riders: everyone.filter(r => r !== me).map(r => [r.id, r.name, round(r.x), round(r.d), round(r.v), round(r.lift), round(r.lean), r.alive ? 1 : 0, r.ts]),
      cars: cars.filter(c => c.d - me.d > -50 && c.d - me.d < 240).map(c => [c.id, c.kind, c.color, round(c.x), round(c.d), round(c.v), c.braking ? 1 : 0, c.blink]),
    }));
  }
}

// the built site (bun run build)
const site = join(import.meta.dir, '../dist');
type Connection = Rider | VolleyPlayer;
const isVolley = (socket: import('bun').ServerWebSocket<Connection>): socket is import('bun').ServerWebSocket<VolleyPlayer> => 'game' in socket.data;
const server = Bun.serve<Connection>({
  port: PORT, hostname: HOST,
  async fetch(req, server) {
    const { pathname } = new URL(req.url);
    if (pathname === '/ws/volley') return server.upgrade(req, { data: newVolleyPlayer() }) ? undefined : new Response('upgrade failed', { status: 400 });
    if (pathname === '/ws') return server.upgrade(req, { data: { id: 0, name: '', x: 0, d: 0, v: 0, lift: 0, lean: 0, alive: false, shield: 0, bumped: 0, ts: 0 } }) ? undefined : new Response('upgrade failed', { status: 400 });
    const file = join(site, pathname === '/' ? 'index.html' : pathname);
    if (!file.startsWith(site + sep) || !(await Bun.file(file).exists())) return new Response('not found', { status: 404 });
    return new Response(Bun.file(file), { headers: pathname === '/' ? { 'cache-control': 'no-store' } : {} });
  },
  websocket: {
    maxPayloadLength: 512, idleTimeout: 30,
    message(connection, raw) {
      let m: Record<string, unknown>;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (isVolley(connection)) return volleyMessage(connection, m);
      const socket = connection as Socket, r = socket.data;
      if (m?.t === 'join' && !r.id) {
        if (riders.size >= MAX_RIDERS) { socket.send(JSON.stringify({ t: 'full', max: MAX_RIDERS })); return socket.close(); }
        r.id = nextRider++; r.name = String(m.name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || `Piloto ${r.id}`;
        riders.add(socket); spawn(socket);
      } else if (!r.id) return;
      else if (m.t === 'spawn' && !r.alive) spawn(socket);
      else if (m.t === 'down') r.alive = false;
      else if (m.t === 'state' && r.alive) {
        r.x = clamp(m.x, -5.6, 5.6); r.d = clamp(m.d, r.d - 5, r.d + 20); r.v = clamp(m.v, 0, 60); r.lift = clamp(m.lift, 0, 1.6); r.lean = clamp(m.lean, -1, 1); r.ts = clamp(m.ts, 0, 1e12);
      }
    },
    close(connection) { if (isVolley(connection)) volleyClose(connection); else riders.delete(connection as Socket); },
  },
});

setInterval(() => { if (!riders.size) { cars.length = 0; return; } drive(TICK); collide(TICK); broadcast(); }, TICK * 1000);

const lan = Object.values(networkInterfaces()).flat().filter(i => i?.family === 'IPv4' && !i.internal).map(i => `http://${i!.address}:${server.port}`);
console.log(`Este equipo: http://localhost:${server.port}`);
if (HOST === '0.0.0.0') console.log(`Misma red: ${lan.join('  ') || 'sin red local'}`);
