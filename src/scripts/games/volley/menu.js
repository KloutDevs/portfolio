import { MATCH } from './rules.js';
import { CUP, CUP_POINTS } from './cup.js';
import { BALLS, LOOK, LOOK_LABELS, partOf, withPart } from './look.js';
import { EMOTES } from './emotes.js';
import { DRILLS } from './texts.js';
import { button, choices, element, field, swatches, tabs } from './dom.js';

const LEVEL_NAMES = [['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']], FORMATS = [[false, '1 contra 1'], [true, '2 contra 2']];
const NAME_KEY = 'rideName', CODE_LENGTH = 4;
const recall = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
const remember = name => { try { localStorage.setItem(NAME_KEY, name); } catch {} };

export function makeMenu({ values }, { onChange, onSolo, onCup, onTrain, onPractice, onOnline, onTab, onPreview }) {
  const root = element('section', 'volley-menu volley-card'), status = element('p', 'volley-status'); status.setAttribute('role', 'status');

  const play = element('div', 'volley-page'), cup = button('', 'volley-cup', () => onCup()), cupTitle = element('b', '', 'Copa del garaje'), cupState = element('span'), train = button('', 'volley-train', () => onTrain());
  cup.append(cupTitle, cupState);
  play.append(
    choices('Nivel del bot', LEVEL_NAMES, values.level, value => onChange('level', value)), choices('Formato', FORMATS, values.duos, value => onChange('duos', value)),
    button('Jugar contra el bot', 'volley-start', () => onSolo()), cup, element('h3', '', 'Práctica libre')
  );
  const drills = element('div', 'volley-row'); for (const [kind, label] of Object.entries(DRILLS)) drills.append(button(label, '', () => onPractice(kind)));
  play.append(drills, train, element('p', 'volley-note', `Partido a ${MATCH.points} puntos con 2 de ventaja. Cada equipo tiene ${MATCH.touches} toques.`));

  const online = element('div', 'volley-page'), nick = field('Tu nombre', 14), code = field('Código', CODE_LENGTH), invite = element('p', 'volley-invite');
  nick.value = recall(); code.className = 'volley-code'; code.autocapitalize = 'characters'; code.autocomplete = 'off'; code.spellcheck = false; invite.hidden = true;
  code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  const go = options => { remember(nick.value); onOnline({ name: nick.value, level: values.level, ...options }); };
  const enterRoom = () => { if (code.value.length === CODE_LENGTH) go({ room: code.value }); else { status.textContent = 'El código de la sala tiene 4 letras o números.'; code.focus(); } };
  nick.onkeydown = e => { if (e.key === 'Enter') { if (code.value) enterRoom(); else go({}); } }; code.onkeydown = e => { if (e.key === 'Enter') enterRoom(); };
  const rooms = element('div', 'volley-online');
  rooms.append(nick, button('Crear sala', 'volley-start', () => go({ create: true })), code, button('Entrar', 'volley-enter', enterRoom), button('Partida abierta', 'volley-open', () => go({})));
  if (location.protocol.startsWith('http')) online.append(invite, rooms, element('p', 'volley-note', `En una sala eliges equipo, invitas con un enlace y empiezan cuando todos estén listos. Caben ${MATCH.maxPlayers} personas. En la partida abierta juegas con quien esté conectado.`));
  else online.append(element('p', '', 'El juego en línea necesita abrir la página desde su servidor.'));

  const outfit = element('div', 'volley-page volley-outfit');
  for (const [part, options] of Object.entries(LOOK)) {
    const pick = index => onChange('look', withPart(values.look, part, index)), colored = typeof options[0][1] === 'number';
    outfit.append(colored ? swatches(LOOK_LABELS[part], options, partOf(values.look, part), pick) : choices(LOOK_LABELS[part], options.map(([label], index) => [index, label]), partOf(values.look, part), pick));
  }
  const balls = Object.entries(BALLS);
  outfit.append(swatches('Pelota', balls.map(([, { label, colors }]) => [label, colors]), balls.findIndex(([name]) => name === values.ball), index => onChange('ball', balls[index][0])), element('p', 'volley-note', 'La camiseta lleva el color de tu equipo. La pelota que elijas la ves solo tú.'));
  const dances = element('div', 'volley-row'); EMOTES.forEach(({ label }, kind) => dances.append(button(label, '', () => onPreview(kind)))); outfit.append(element('h3', '', 'Prueba los bailes'), dances);

  const guide = element('div', 'volley-page'), help = element('dl'); guide.append(help);
  const pages = tabs([['play', 'Jugar', play], ['online', 'En línea', online], ['outfit', 'Tu jugador', outfit], ['guide', 'Controles', guide]], name => { root.scrollTop = 0; root.classList.toggle('dressing', name === 'outfit'); onTab(name); });
  root.append(element('h2', '', 'Vóley de playa'), status, pages.bar, play, online, outfit, guide);

  return {
    root,
    open: pages.open,
    status(text) { status.textContent = text; },
    invite(room) { invite.hidden = false; invite.textContent = `Te invitaron a la sala ${room}. Escribe tu nombre y entra.`; code.value = room; rooms.classList.add('invited'); pages.open('online'); },
    welcome() { invite.hidden = true; rooms.classList.remove('invited'); },
    refresh(texts) {
      train.textContent = values.trained ? 'Repetir el tutorial' : 'Tutorial: aprende en un minuto';
      const won = values.cups ? ` Copas ganadas: ${values.cups}.` : '';
      cupState.textContent = values.cupRound ? `Vas por: ${CUP[values.cupRound].title.toLowerCase()}.${won}` : `Tres rivales, partidos a ${CUP_POINTS.points}.${won}`;
      help.replaceChildren(...texts.help.flatMap(([key, meaning]) => [element('dt', '', key), element('dd', '', meaning)]));
    }
  };
}
