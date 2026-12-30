import { createMatch } from '../src/scripts/games/volley/match.js';
import { MATCH } from '../src/scripts/games/volley/rules.js';

type Match = ReturnType<typeof createMatch>;
type Room = { code: string; sockets: Set<Socket>; match: Match; started: boolean; duos: boolean };
export type VolleyPlayer = { game: 'volley'; id: number; name: string; team: number; echo: number; room: Room | null };
type Socket = import('bun').ServerWebSocket<VolleyPlayer>;

const STEP = 1 / 60, SERVE_SECONDS = 12, RESTART_SECONDS = 8, MAX_ROOMS = 60, CODE_LENGTH = 4, CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PUBLIC = '';
const KINDS = new Set(['hit', 'set', 'jump', 'dive']);
const rooms = new Map<string, Room>();
let nextId = 1, last = performance.now(), frame = 0;

const finite = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const cleanName = (value: unknown, id: number) => String(value ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || `Jugador ${id}`;
const cleanCode = (value: unknown) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
const round = (value: unknown) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value);

export const newVolleyPlayer = (): VolleyPlayer => ({ game: 'volley', id: 0, name: '', team: 0, echo: 0, room: null });

function openRoom(code: string): Room {
  const sockets = new Set<Socket>();
  const emit = (event: object) => { if (room.started) broadcast(room, event); };
  const room: Room = { code, sockets, started: false, duos: false, match: createMatch({ emit, serveLimit: SERVE_SECONDS, restartAfter: RESTART_SECONDS }) };
  rooms.set(code, room);
  return room;
}
function freshCode() {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.random() * CODE_LETTERS.length | 0]).join('');
    if (!rooms.has(code)) return code;
  }
}
function broadcast(room: Room, message: object) {
  const text = JSON.stringify(message);
  for (const socket of room.sockets) socket.send(text);
}
const teamSize = (room: Room, team: number) => [...room.sockets].filter(socket => socket.data.team === team).length;
const fitsSingles = (room: Room) => teamSize(room, 0) <= 1 && teamSize(room, 1) <= 1;
function announceLobby(room: Room) {
  const players = [...room.sockets].map(({ data }) => ({ id: data.id, name: data.name, team: data.team }));
  broadcast(room, { t: 'lobby', room: room.code, host: players[0]?.id ?? -1, max: MATCH.maxPlayers, teamMax: MATCH.maxPlayers / 2, duos: room.duos || !fitsSingles(room), singles: fitsSingles(room), players });
}
function startRoom(room: Room) {
  room.match.configure({ duos: room.duos, balanced: Math.abs(teamSize(room, 0) - teamSize(room, 1)) < 2 });
  for (const { data } of room.sockets) room.match.join(data.id, data.name, data.team);
  room.started = true;
  room.match.restart();
}
function refuse(socket: Socket, reason: object) { socket.send(JSON.stringify(reason)); socket.close(); }

function enterRoom(socket: Socket, m: Record<string, unknown>) {
  const player = socket.data, code = cleanCode(m.room);
  if (m.create === true && rooms.size >= MAX_ROOMS) return refuse(socket, { t: 'busy' });
  const room = m.create === true ? openRoom(freshCode()) : rooms.get(code) ?? (code === PUBLIC ? openRoom(PUBLIC) : null);
  if (!room) return refuse(socket, { t: 'missing', room: code });
  if (room.sockets.size >= MATCH.maxPlayers) return refuse(socket, { t: 'full', max: MATCH.maxPlayers });
  player.id = nextId++; player.room = room; player.name = cleanName(m.name, player.id);
  if (!room.sockets.size) { room.match.setLevel(m.level); room.duos = m.duos === true; }
  player.team = teamSize(room, 0) <= teamSize(room, 1) ? 0 : 1;
  room.sockets.add(socket);
  socket.send(JSON.stringify({ t: 'welcome', id: player.id, room: room.code }));
  if (room.started) room.match.join(player.id, player.name);
  else announceLobby(room);
}

export function volleyMessage(socket: Socket, m: Record<string, unknown>) {
  const player = socket.data;
  if (!player.room) { if (m.t === 'join') enterRoom(socket, m); return; }
  const { match, started, sockets } = player.room;
  if (!started) {
    const room = player.room, host = sockets.values().next().value?.data.id === player.id;
    if (m.t === 'start' && host) return startRoom(room);
    if (m.t === 'format' && host) room.duos = m.duos === true;
    else if (m.t === 'team' && (m.team === 0 || m.team === 1) && m.team !== player.team && teamSize(room, m.team) < MATCH.maxPlayers / 2) player.team = m.team;
    else return;
    announceLobby(room);
    return;
  }
  if (m.t === 'state') {
    player.echo = finite(m.ts);
    match.report(player.id, { round: finite(m.round), x: finite(m.x), y: finite(m.y), z: finite(m.z), vx: finite(m.vx), vz: finite(m.vz), aimX: finite(m.aimX), aimZ: finite(m.aimZ) });
  } else if (m.t === 'press') match.press(player.id, KINDS.has(m.kind as string) ? m.kind : 'hit');
  else if (m.t === 'release') match.release(player.id, finite(m.power));
  else if (m.t === 'skip') match.skip(player.id);
}

export function volleyClose(socket: Socket) {
  const { room, id } = socket.data;
  if (!room?.sockets.delete(socket)) return;
  room.match.leave(id);
  if (!room.sockets.size) rooms.delete(room.code);
  else if (!room.started) announceLobby(room);
}

setInterval(() => {
  const now = performance.now(), elapsed = Math.min(.1, (now - last) / 1000), sending = frame++ % 2 === 0;
  last = now;
  for (const { match, sockets, started } of rooms.values()) {
    if (!started) continue;
    match.step(elapsed);
    if (!sending) continue;
    const world = JSON.stringify(match.snapshot(), (_, value) => round(value)).slice(1);
    for (const socket of sockets) { socket.send(`{"t":"snap","echo":${socket.data.echo},${world}`); socket.data.echo = 0; }
  }
}, STEP * 1000);
