import { COURT, MATCH, SERVE } from './rules.js';
import { SENSITIVITY } from './settings.js';

const element = (tag, className, text = '') => { const made = document.createElement(tag); if (className) made.className = className; if (text) made.textContent = text; return made; };
const touchScreen = matchMedia('(pointer: coarse)').matches;
const KEYBOARD_HELP = [
  ['W A S D', 'Moverte'], ['Ratón o flechas', 'Mirar: tu tiro va hacia donde miras, más largo si miras arriba'], ['Clic o J', 'Golpear, rematar en el aire y sacar'], ['Clic derecho o K', 'Levantarla cerca de la red. En el aire, finta'],
  ['Espacio o rueda', 'Saltar. En la red, bloqueas. Al sacar, saque en salto'], ['Mayús, L o clic de rueda', 'Plancha: te tiras a salvar la pelota']
];
const TOUCH_HELP = [
  ['Lado izquierdo', 'Arrastra para moverte'], ['Lado derecho', 'Arrastra para mirar: tu tiro va hacia donde miras, más largo si miras arriba'], ['Golpear', 'Recibir, rematar en el aire y sacar'], ['Levantar', 'Subirla cerca de la red. En el aire, finta'],
  ['Saltar', 'Rematar arriba. En la red, bloqueas. Al sacar, saque en salto'], ['Plancha', 'Te tiras a salvar la pelota']
];
const LEVEL_NAMES = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' }, FORMATS = [[false, '1 contra 1'], [true, '2 contra 2']], HOUR_NAMES = { auto: 'Como el garaje', day: 'Día', sunset: 'Atardecer', night: 'Noche' };

export function makeHud(hud, settings, { onSolo, onTrain, onOnline, onStart, onTeam, onFormat, onLeaveLobby, onAgain, onMute, onSettings, onChange, onLeaveLesson, onSkipReplay }) {
  hud.classList.add('volleying');
  const board = element('div', 'volley-board'), mine = element('div', 'volley-side mine'), rival = element('div', 'volley-side rival'), info = element('p', 'volley-info');
  const names = [element('span'), element('span')], points = [element('b'), element('b')];
  const streaks = [element('em'), element('em')];
  mine.append(names[0], streaks[0], points[0]); rival.append(points[1], streaks[1], names[1]); board.append(mine, rival, info);
  const message = element('p', 'msg'); message.setAttribute('role', 'status');
  const praise = element('p', 'volley-praise'), hint = element('p', 'volley-hint'), arrow = element('div', 'volley-arrow'), meter = element('div', 'volley-meter'), needle = element('i'), zone = element('u');
  meter.append(zone, needle); zone.style.left = `${(SERVE.sweet - SERVE.window) * 100}%`; zone.style.width = `${SERVE.window * 200}%`;
  const radar = element('canvas', 'volley-radar'); radar.width = 200; radar.height = 340; const ink = radar.getContext('2d');
  const again = element('button', 'again', 'Jugar otra vez'), mute = element('button', 'mute', 'Silenciar');
  const tune = element('button', 'volley-tune', 'Ajustes'), menu = element('section', 'volley-menu');
  function choices(label, options, chosen, onPick) {
    const group = element('div', 'volley-choice'), title = element('span', '', label), row = element('div');
    group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
    const buttons = options.map(([value, text]) => { const button = element('button', '', text); button.type = 'button'; button.onclick = () => { mark(value); onPick(value); }; row.append(button); return [value, button]; });
    const mark = value => { for (const [own, button] of buttons) button.setAttribute('aria-pressed', String(own === value)); };
    mark(chosen); group.append(title, row);
    return group;
  }
  const field = (placeholder, max) => { const input = element('input'); input.maxLength = max; input.placeholder = placeholder; input.setAttribute('aria-label', placeholder); return input; };
  const { values } = settings, play = element('div', 'volley-play'), guide = element('div', 'volley-guide'), solo = element('button', 'volley-start', 'Jugar contra el bot'), train = element('button', 'volley-train', values.trained ? 'Repetir el tutorial' : 'Tutorial: aprende en un minuto');
  const online = element('div', 'volley-online'), nick = field('Tu nombre', 14), join = element('button', '', 'Partida abierta'), create = element('button', '', 'Crear sala'), code = field('Código', 4), enter = element('button', '', 'Entrar'), help = element('dl');
  for (const [key, meaning] of touchScreen ? TOUCH_HELP : KEYBOARD_HELP) help.append(element('dt', '', key), element('dd', '', meaning));
  try { nick.value = localStorage.getItem('rideName') || ''; } catch {}
  code.className = 'volley-code'; code.autocapitalize = 'characters'; code.autocomplete = 'off'; code.spellcheck = false; code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  online.append(nick, join, create, code, enter);
  const status = element('p', 'volley-status'); status.setAttribute('role', 'status');
  play.append(
    element('h2', '', 'Vóley de playa'), status, element('p', '', `Gana quien llegue a ${MATCH.points} puntos con 2 de ventaja. Cada equipo tiene ${MATCH.touches} toques.`),
    choices('Nivel del bot', Object.entries(LEVEL_NAMES), values.level, value => settings.change('level', value)), choices('Formato', FORMATS, values.duos, value => settings.change('duos', value)), solo, train
  );
  if (location.protocol.startsWith('http')) play.append(element('h3', '', 'En línea'), online, element('p', 'volley-note', `Hasta ${MATCH.maxPlayers} personas por sala. Crea una sala y pasa el código para jugar solo con tus amigos. Los bots completan el 2 contra 2.`));
  guide.append(element('h3', '', 'Cómo se juega'), help); menu.append(play, guide);

  const lobby = element('section', 'volley-menu volley-lobby'), lobbyTitle = element('h2'), lobbyCode = element('p', 'volley-room'), lobbyCount = element('h3'), format = element('div', 'volley-choice'), formatRow = element('div'), teams = element('div', 'volley-teams'), lobbyNote = element('p', 'volley-note');
  const copy = element('button', '', 'Copiar código'), start = element('button', 'volley-start'), quit = element('button', 'volley-train', 'Salir de la sala');
  format.append(element('span', '', 'Formato'), formatRow);
  const formats = FORMATS.map(([duos, text]) => { const button = element('button', '', text); button.type = 'button'; button.onclick = () => { button.blur(); onFormat(duos); }; formatRow.append(button); return [duos, button]; });
  lobby.append(lobbyTitle, lobbyCode, copy, lobbyCount, format, teams, lobbyNote, start, quit); lobby.hidden = true;
  let roomCode = '';
  copy.onclick = () => navigator.clipboard.writeText(roomCode).then(() => { copy.textContent = 'Código copiado'; });
  start.onclick = () => { start.blur(); onStart(); }; quit.onclick = () => { quit.blur(); onLeaveLobby(); };
  function showLobby({ room, host, self, max, teamMax, duos, singles, players }) {
    if (room !== roomCode) copy.textContent = 'Copiar código';
    roomCode = room; menu.hidden = true; lobby.hidden = false;
    lobbyTitle.textContent = room ? 'Sala de espera' : 'Partida abierta';
    lobbyCode.textContent = room; lobbyCode.hidden = !room; copy.hidden = !room || !navigator.clipboard;
    lobbyCount.textContent = `En la sala: ${players.length} de ${max}`;
    for (const [value, button] of formats) { button.setAttribute('aria-pressed', String(value === duos)); button.disabled = self !== host || (!value && !singles); }
    teams.replaceChildren(...[0, 1].map(team => {
      const column = element('div'), list = element('ul'), members = players.filter(player => player.team === team), mine = members.some(player => player.id === self);
      for (const player of members) {
        const row = element('li'), tags = [player.id === self && 'Tú', player.id === host && 'Anfitrión'].filter(Boolean).join(', ');
        row.append(element('b', '', player.name), element('span', '', tags));
        list.append(row);
      }
      for (let count = members.length; count < (duos ? 2 : 1); count++) list.append(element('li', 'bot', 'Bot'));
      column.append(element('h4', '', `Equipo ${team + 1}`), list);
      if (!mine && members.length < teamMax) { const pick = element('button', '', 'Pasarme aquí'); pick.type = 'button'; pick.onclick = () => onTeam(team); column.append(pick); }
      return column;
    }));
    const owner = players.find(player => player.id === host)?.name, alone = players.length === 1;
    start.hidden = self !== host; start.textContent = !alone ? 'Empezar partido' : duos ? 'Empezar con bots' : 'Empezar contra un bot';
    lobbyNote.textContent = self !== host ? `${owner} elige el formato y empieza el partido.` : alone ? (room ? 'Pasa el código a tus amigos. También puedes empezar ahora con bots.' : 'Quien elija «Partida abierta» entra aquí.') : singles ? 'Para jugar juntos contra los bots, pónganse en el mismo equipo.' : 'Los puestos libres los ocupan los bots. Para el 1 contra 1, cada uno va en un equipo distinto.';
  }

  const panel = element('section', 'volley-panel'), closePanel = element('button', 'volley-start', 'Listo'), speed = element('input'), speedRow = element('label', 'volley-range'), speedValue = element('b'), followRow = element('label', 'volley-check'), follow = element('input');
  const showSpeed = () => { speedValue.textContent = `${Math.round(speed.value * 100)} %`; };
  Object.assign(speed, { type: 'range', min: SENSITIVITY.low, max: SENSITIVITY.high, step: .05, value: values.sensitivity }); showSpeed(); speed.oninput = () => { showSpeed(); onChange('sensitivity', Number(speed.value)); };
  speedRow.append(element('span', '', touchScreen ? 'Sensibilidad al mirar' : 'Sensibilidad del ratón'), speedValue, speed);
  follow.type = 'checkbox'; follow.checked = values.follow; follow.onchange = () => onChange('follow', follow.checked); followRow.append(follow, element('span', '', 'La cámara sigue un poco la pelota'));
  panel.append(element('h2', '', 'Ajustes'), speedRow, followRow, choices('Hora de la cancha', Object.entries(HOUR_NAMES), values.hour, value => onChange('hour', value)), closePanel); panel.hidden = true;

  const lesson = element('div', 'volley-lesson'), lessonStep = element('b'), lessonText = element('p'), leave = element('button', '', touchScreen ? 'Saltar tutorial' : 'Saltar tutorial (N)');
  lesson.append(lessonStep, lessonText, leave); lesson.hidden = true;
  const film = element('div', 'volley-film'), skipFilm = element('button', '', 'Saltar'); film.append(element('b', '', 'Repetición'), skipFilm); film.hidden = true;
  const sight = element('div', 'volley-sight'), mark = element('div', 'volley-mark', 'Pelota');
  hud.append(sight, mark, board, lesson, message, praise, hint, arrow, meter, radar, film, again, mute, tune, menu, lobby, panel);
  let training = false, filming = false, playing = false;
  function setVisible(on) {
    playing = on; board.hidden = !on || training || filming; radar.hidden = !on || filming; lesson.hidden = !on || !training; film.hidden = !filming;
    if (!on || filming) for (const part of [again, meter, arrow, hint, sight, mark]) part.hidden = true;
  }
  setVisible(false);
  const goOnline = options => { try { localStorage.setItem('rideName', nick.value); } catch {} onOnline({ name: nick.value, level: values.level, duos: values.duos, ...options }); };
  const goRoom = () => { if (code.value.length === 4) goOnline({ room: code.value }); else { status.textContent = 'El código de la sala tiene 4 letras o números.'; code.focus(); } };
  solo.onclick = () => onSolo(); train.onclick = () => onTrain();
  join.onclick = () => goOnline({}); create.onclick = () => goOnline({ create: true }); enter.onclick = goRoom;
  nick.onkeydown = e => { if (e.key === 'Enter') goOnline({}); }; code.onkeydown = e => { if (e.key === 'Enter') goRoom(); };
  tune.onclick = () => { tune.blur(); onSettings(); }; closePanel.onclick = () => onSettings(); leave.onclick = () => { leave.blur(); onLeaveLesson(); }; skipFilm.onclick = () => { skipFilm.blur(); onSkipReplay(); };
  again.onclick = () => { again.blur(); onAgain(); };
  mute.onclick = () => { mute.textContent = onMute() ? 'Activar sonido' : 'Silenciar'; mute.blur(); };

  let messageLeft = 0, praiseLeft = 0;
  function drawRadar(view) {
    const scale = 15, toX = x => 100 + x * scale, toY = z => 170 + z * scale;
    ink.clearRect(0, 0, 200, 340); ink.fillStyle = '#15161cd9'; ink.fillRect(0, 0, 200, 340); ink.fillStyle = '#d8bd88'; ink.fillRect(toX(-COURT.halfWidth), toY(-COURT.halfLength), 8 * scale, 16 * scale);
    ink.strokeStyle = '#1f5fa8'; ink.lineWidth = 4; ink.strokeRect(toX(-COURT.halfWidth), toY(-COURT.halfLength), 8 * scale, 16 * scale);
    ink.fillStyle = '#22242c'; ink.fillRect(toX(-4.6), 167, 9.2 * scale, 6);
    if (view.aim) { ink.strokeStyle = '#0b4fa0'; ink.lineWidth = 4; const x = toX(view.aim.x), y = toY(view.aim.z); ink.beginPath(); ink.moveTo(x - 9, y); ink.lineTo(x + 9, y); ink.moveTo(x, y - 9); ink.lineTo(x, y + 9); ink.stroke(); }
    if (view.landing) { ink.strokeStyle = '#8a2413'; ink.lineWidth = 4; ink.beginPath(); ink.arc(toX(view.landing.x), toY(view.landing.z), 10, 0, 7); ink.stroke(); }
    for (const p of view.players) {
      ink.save(); ink.translate(toX(p.x), toY(p.z)); if (p.z < 0) ink.rotate(Math.PI);
      ink.fillStyle = p.self ? '#ffffff' : p.mate ? '#2f7fd0' : '#d9482f'; ink.strokeStyle = '#111217'; ink.lineWidth = 3; ink.beginPath(); ink.moveTo(0, -12); ink.lineTo(10, 9); ink.lineTo(-10, 9); ink.closePath(); ink.fill(); ink.stroke(); ink.restore();
    }
    ink.fillStyle = '#ffd451'; ink.strokeStyle = '#111217'; ink.lineWidth = 3; ink.beginPath(); ink.arc(toX(view.ball.x), toY(view.ball.z), 6 + Math.min(5, view.ball.y), 0, 7); ink.fill(); ink.stroke();
  }
  return {
    lobby: showLobby,
    menu(open, text = '') { menu.hidden = !open; lobby.hidden = true; if (open) training = filming = false; setVisible(!open); status.textContent = open ? text : ''; message.textContent = ''; if (open) { praise.textContent = ''; menu.scrollTop = 0; if (values.trained) train.textContent = 'Repetir el tutorial'; } else if (document.activeElement !== document.body) document.activeElement?.blur(); },
    panel(open) { panel.hidden = !open; menu.inert = lobby.inert = open; if (!open) document.activeElement?.blur(); },
    lesson(view) { training = !!view; if (view) { lessonStep.textContent = view.title; if (lessonText.textContent !== view.text) lessonText.textContent = view.text; } setVisible(playing); },
    replay(on) { filming = on; if (on) message.textContent = ''; setVisible(playing); },
    say(text, seconds = 2.2) { message.textContent = text; messageLeft = seconds; },
    praise(text) { praise.textContent = text; praise.classList.remove('pop'); void praise.offsetWidth; praise.classList.add('pop'); praiseLeft = .9; },
    again(show) { if (again.hidden === show) again.hidden = !show; },
    score(view) {
      const wanted = [view.names[0], view.names[1], view.score[0], view.score[1], view.info];
      view.streaks.forEach((count, i) => { const text = count > 1 ? `Racha ${count}` : ''; if (streaks[i].textContent !== text) streaks[i].textContent = text; });
      [names[0], names[1], points[0], points[1], info].forEach((part, i) => { if (part.textContent !== String(wanted[i])) part.textContent = wanted[i]; });
      mine.classList.toggle('serving', view.serving === 0); rival.classList.toggle('serving', view.serving === 1);
    },
    hint(text) { if (hint.textContent !== text) hint.textContent = text; hint.hidden = !text; },
    arrow(angle) { arrow.hidden = angle === null; if (angle !== null) arrow.style.transform = `translateX(-50%) rotate(${angle}rad)`; },
    meter(value) { meter.hidden = value === null; if (value !== null) needle.style.left = `${value * 100}%`; },
    radar: drawRadar,
    sight(show, place) { sight.hidden = !show; if (show) { sight.style.left = place ? `${place.x}%` : ''; sight.style.top = place ? `${place.y}%` : ''; } },
    ballMark(place) { mark.hidden = !place; if (place) { mark.style.left = `clamp(46px, ${place.x}%, calc(100% - 46px))`; mark.style.top = `${place.y}%`; } },
    update(dt) { if ((messageLeft -= dt) <= 0 && message.textContent) message.textContent = ''; if ((praiseLeft -= dt) <= 0 && praise.textContent) praise.textContent = ''; },
    touchScreen,
    dispose() { hud.classList.remove('volleying'); }
  };
}
