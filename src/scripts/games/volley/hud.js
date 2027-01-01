import { COURT, SERVE } from './rules.js';
import { GESTURES } from './gestures.js';
import { EMOTES, EMOTE_KEYS } from './emotes.js';
import { ICONS, button, element, iconButton, setIcon } from './dom.js';
import { makeMenu } from './menu.js';
import { makeLobby, makePause, makePreferences, makeSummary } from './sheets.js';

const touchScreen = matchMedia('(pointer: coarse)').matches;
const upright = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)');
const TRAY = { gesture: { columns: 3, step: 90 }, emote: { columns: 4, step: 60 } }, TRAY_ROW = 36;

export function makeHud(hud, settings, actions) {
  const { values } = settings;
  hud.classList.add('volleying'); hud.classList.toggle('touch', touchScreen); hud.parentNode.style.setProperty('--exit-icon', ICONS.exit);
  const board = element('div', 'volley-board'), mine = element('div', 'volley-side mine'), rival = element('div', 'volley-side rival'), info = element('p', 'volley-info');
  const names = [element('span'), element('span')], points = [element('b'), element('b')], streaks = [element('em'), element('em')];
  mine.append(names[0], streaks[0], points[0]); rival.append(points[1], streaks[1], names[1]); board.append(mine, rival, info);
  const message = element('p', 'msg'); message.setAttribute('role', 'status');
  const praise = element('p', 'volley-praise'), hint = element('p', 'volley-hint'), arrow = element('div', 'volley-arrow'), meter = element('div', 'volley-meter'), needle = element('i'), zone = element('u');
  meter.append(zone, needle); zone.style.left = `${(SERVE.sweet - SERVE.window) * 100}%`; zone.style.width = `${SERVE.window * 200}%`;
  const radar = element('canvas', 'volley-radar'); radar.width = 200; radar.height = 340; const ink = radar.getContext('2d');
  const lesson = element('div', 'volley-lesson'), lessonStep = element('b'), lessonText = element('p'), leave = button('', '', actions.onLeaveLesson); lesson.append(lessonStep, lessonText, leave);
  const film = element('div', 'volley-film'); film.append(element('b', '', 'Repetición'), button('Saltar', '', actions.onSkipReplay));
  const sight = element('div', 'volley-sight'), mark = element('div', 'volley-mark', 'Pelota'), lookTip = element('p', 'volley-look-tip', 'Desliza aquí para mirar');
  const turnCard = element('section', 'volley-turn'); turnCard.setAttribute('role', 'alert');
  turnCard.append(element('i'), element('h2', '', 'Gira el teléfono'), element('p', '', 'El vóley se juega en horizontal. Si la pantalla no gira, desactiva el bloqueo de giro del teléfono.'), button('Volver al menú del vóley', '', actions.onMenu));

  const pause = iconButton('pause', 'Pausa', actions.onPause), say = iconButton('gesture', 'Mensajes y bailes', () => actions.onTray(tray.hidden)), tune = iconButton('settings', 'Ajustes', actions.onSettings), mute = iconButton('sound', 'Silenciar', actions.onMute);
  const tools = element('div', 'volley-tools'); pause.classList.add('volley-pause-button'); tools.append(say, tune, mute);
  const tray = element('div', 'volley-tray'), trayTabs = element('div', 'volley-tray-tabs'), trayHandles = { gesture: button('Mensajes', '', () => openTray('gesture')), emote: button('Bailes', '', () => openTray('emote')) }; tray.hidden = true;
  const fillTray = (labels, onPick) => labels.map((text, kind) => { const made = button(touchScreen ? text : `${EMOTE_KEYS[kind]}. ${text}`, '', () => onPick(kind)); tray.append(made); return made; });
  trayTabs.append(...Object.values(trayHandles)); tray.append(trayTabs);
  const trayLists = { gesture: fillTray(GESTURES, actions.onGesture), emote: fillTray(EMOTES.map(({ label }) => label), actions.onEmote) };
  const top = element('div', 'volley-top'), bottom = element('div', 'volley-bottom'), low = touchScreen ? top : bottom;
  top.append(board, lesson); low.append(...(touchScreen ? [hint, meter, arrow] : [arrow, meter, hint])); top.append(message, praise);

  const menu = makeMenu(settings, actions), preferences = makePreferences(settings, touchScreen, { onChange: actions.onChange, onClose: actions.onSettings });
  const pauseCard = makePause({ onResume: actions.onPause, onRestart: actions.onRestart, onSettings: actions.onSettings, onMenu: actions.onMenu, onLeave: actions.onLeave, onGesture: actions.onGesture, onEmote: actions.onEmote }), summary = makeSummary({ onNext: actions.onNext, onMenu: actions.onMenu }), lobby = makeLobby({ onTeam: actions.onTeam, onReady: actions.onReady, onLeave: actions.onMenu });
  const sheet = element('div', 'volley-sheet'), cards = { menu: menu.root, settings: preferences.root, pause: pauseCard.root, summary: summary.root, lobby: lobby.root };
  sheet.append(...Object.values(cards));
  hud.append(sight, mark, radar, top, bottom, film, pause, tools, tray, lookTip, sheet, turnCard);
  upright.addEventListener('change', actions.onTurn);
  let training = false, filming = false, playing = false, current = null, messageLeft = 0, praiseLeft = 0, trayMode = 'gesture';

  function openTray(mode) {
    tray.hidden = !mode; hud.classList.toggle('choosing', !!mode); if (mode) trayMode = mode; tray.classList.toggle('dances', trayMode === 'emote');
    for (const [own, list] of Object.entries(trayLists)) { trayHandles[own].setAttribute('aria-pressed', String(own === trayMode)); for (const made of list) { made.hidden = own !== trayMode; made.classList.remove('picked'); } }
  }

  function arrange() {
    const covered = current !== null;
    hud.classList.toggle('playing', playing); hud.classList.toggle('covered', covered); hud.classList.toggle('filming', filming); hud.classList.toggle('training', training);
    board.hidden = training; lesson.hidden = !training; film.hidden = !filming || covered; pause.hidden = !playing; turnCard.hidden = !playing || !upright.matches; lookTip.hidden = !playing || covered || filming || !touchScreen || !!values.learned.look;
    if (!playing || filming || covered) { hint.hidden = meter.hidden = arrow.hidden = sight.hidden = mark.hidden = tray.hidden = true; hud.classList.remove('choosing'); }
  }
  function show(name) {
    if (current === 'settings' && name !== 'settings') preferences.close();
    current = name; sheet.hidden = !name;
    for (const [own, part] of Object.entries(cards)) part.hidden = own !== name;
    sheet.classList.toggle('aside', name === 'menu' && menu.root.classList.contains('dressing'));
    arrange();
    if (!name) { if (document.activeElement !== document.body) document.activeElement?.blur(); return; }
    cards[name].scrollTop = 0; cards[name].tabIndex = -1; cards[name].focus({ preventScroll: true });
  }
  function apply(texts) {
    hud.classList.toggle('lefty', values.lefty); hud.classList.toggle('big', values.bigText); hud.classList.toggle('clear', values.clearColors);
    hud.style.setProperty('--pad', values.padSize); hud.style.setProperty('--pad-alpha', values.padOpacity);
    setIcon(mute, values.muted ? 'muted' : 'sound', values.muted ? 'Activar sonido' : 'Silenciar');
    if (texts) menu.refresh(texts);
  }
  show(null);

  function drawRadar(view) {
    const scale = 15, toX = x => 100 + x * scale, toY = z => 170 + z * scale, { colors } = view;
    ink.clearRect(0, 0, 200, 340); ink.fillStyle = '#15161cd9'; ink.fillRect(0, 0, 200, 340); ink.fillStyle = '#d8bd88'; ink.fillRect(toX(-COURT.halfWidth), toY(-COURT.halfLength), 8 * scale, 16 * scale);
    ink.strokeStyle = '#1f5fa8'; ink.lineWidth = 4; ink.strokeRect(toX(-COURT.halfWidth), toY(-COURT.halfLength), 8 * scale, 16 * scale);
    ink.fillStyle = '#22242c'; ink.fillRect(toX(-4.6), 167, 9.2 * scale, 6);
    if (view.aim) { ink.strokeStyle = '#0b4fa0'; ink.lineWidth = 4; const x = toX(view.aim.x), y = toY(view.aim.z); ink.beginPath(); ink.moveTo(x - 9, y); ink.lineTo(x + 9, y); ink.moveTo(x, y - 9); ink.lineTo(x, y + 9); ink.stroke(); }
    if (view.landing) { ink.strokeStyle = '#8a2413'; ink.lineWidth = 4; ink.beginPath(); ink.arc(toX(view.landing.x), toY(view.landing.z), 10, 0, 7); ink.stroke(); }
    for (const p of view.players) {
      ink.save(); ink.translate(toX(p.x), toY(p.z)); if (p.z < 0) ink.rotate(Math.PI);
      ink.fillStyle = p.self ? '#ffffff' : p.mate ? colors.mate : colors.rival; ink.strokeStyle = '#111217'; ink.lineWidth = 3; ink.beginPath(); ink.moveTo(0, -12); ink.lineTo(10, 9); ink.lineTo(-10, 9); ink.closePath(); ink.fill(); ink.stroke(); ink.restore();
    }
    ink.fillStyle = '#ffd451'; ink.strokeStyle = '#111217'; ink.lineWidth = 3; ink.beginPath(); ink.arc(toX(view.ball.x), toY(view.ball.z), 6 + Math.min(5, view.ball.y), 0, 7); ink.fill(); ink.stroke();
  }
  return {
    touchScreen, apply, show, menu, arrange,
    get upright() { return upright.matches; },
    get sheet() { return current; },
    cancelCapture: preferences.close,
    play(on, online = false) { playing = on; if (!on) training = filming = false; say.hidden = !on || !touchScreen; trayTabs.hidden = !online || !touchScreen; message.textContent = praise.textContent = ''; arrange(); },
    pause: pauseCard.show, summary: summary.show, rematch: summary.wait, lobby: lobby.show,
    dressing(on) { sheet.classList.toggle('aside', on); },
    lesson(view) { training = !!view; if (view) { lessonStep.textContent = view.title; if (lessonText.textContent !== view.text) lessonText.textContent = view.text; leave.textContent = view.leave; } arrange(); },
    replay(on) { filming = on; if (on) message.textContent = ''; arrange(); },
    say(text, seconds = 2.2) { message.textContent = text; messageLeft = seconds; },
    praise(text) { praise.textContent = text; praise.classList.remove('pop'); void praise.offsetWidth; praise.classList.add('pop'); praiseLeft = .9; },
    tray: openTray,
    pickFrom({ x, z }) {
      const { columns, step } = TRAY[trayMode], column = Math.max(0, Math.min(columns - 1, Math.floor(columns / 2 + x / step))), { length } = trayLists[trayMode], row = Math.max(0, Math.min(Math.ceil(length / columns), Math.ceil(z / TRAY_ROW)) - 1), kind = Math.min(length - 1, column + row * columns);
      trayLists[trayMode].forEach((made, i) => made.classList.toggle('picked', i === kind));
      return kind;
    },
    score(view) {
      const wanted = [view.names[0], view.names[1], view.score[0], view.score[1], view.info];
      view.streaks.forEach((count, i) => { const text = count > 1 ? `Racha ${count}` : ''; if (streaks[i].textContent !== text) streaks[i].textContent = text; });
      [names[0], names[1], points[0], points[1], info].forEach((part, i) => { if (part.textContent !== String(wanted[i])) part.textContent = wanted[i]; });
      mine.classList.toggle('serving', view.serving === 0); rival.classList.toggle('serving', view.serving === 1);
    },
    hint(text) { if (hint.textContent !== text) hint.textContent = text; hint.hidden = !text || !!message.textContent || current !== null; },
    arrow(angle) { arrow.hidden = angle === null; if (angle !== null) arrow.style.transform = `rotate(${angle}rad)`; },
    meter(value) { meter.hidden = value === null; if (value !== null) needle.style.left = `${value * 100}%`; },
    radar: drawRadar,
    sight(on, place) { sight.hidden = !on; if (on) { sight.style.left = place ? `${place.x}%` : ''; sight.style.top = place ? `${place.y}%` : ''; } },
    ballMark(place) { mark.hidden = !place; if (place) { mark.style.left = `clamp(46px, ${place.x}%, calc(100% - 46px))`; mark.style.top = `${place.y}%`; } },
    update(dt) { if ((messageLeft -= dt) <= 0 && message.textContent) message.textContent = ''; if ((praiseLeft -= dt) <= 0 && praise.textContent) praise.textContent = ''; },
    dispose() { preferences.close(); upright.removeEventListener('change', actions.onTurn); hud.classList.remove('volleying', 'touch', 'playing', 'covered', 'filming', 'training', 'choosing', 'lefty', 'big', 'clear'); }
  };
}
