import * as TRUCO from '#trucardo';

// A full match against Trucardo's engine. The AI only receives its own decision request from the engine.
export function trucoGame(hud, assets) {
  const T = TRUCO, ME = 'p1', AI = 'p2';
  const LABEL = { CALL_ENVIDO: 'Envido', CALL_REAL_ENVIDO: 'Real envido', CALL_FALTA_ENVIDO: 'Falta envido', CALL_FLOR: 'Flor', CALL_CONTRAFLOR: 'Contraflor', CALL_CONTRAFLOR_AL_RESTO: 'Contraflor al resto', CALL_TRUCO: 'Truco', CALL_RETRUCO: 'Quiero retruco', CALL_VALE_CUATRO: 'Quiero vale cuatro', ACCEPT: 'Quiero', DECLINE: 'No quiero', FOLD: 'Irse al mazo' };
  const SUIT = { swords: 'espada', clubs: 'basto', coins: 'oro', cups: 'copa' };
  const img = c => `<img src="${assets.cards[`${c.suit}_${String(c.rank).padStart(2, '0')}`]}" alt="${c.rank} de ${SUIT[c.suit]}">`;
  const back = `<img src="${assets.cards.back}" alt="carta boca abajo">`;
  let state, level = T.getAiLadderLevel(11), options = { targetScore: 15, withFlor: false }, timer, said = '', notes = [], pause = null, alive = true;
  const root = document.createElement('div'); root.className = 'truco'; hud.append(root);

  function lobby() {
    clearTimeout(timer);
    root.innerHTML = `<div class="lobby"><h2>Truco contra la IA de Trucardo</h2><p>${assets.about}</p>
    <label>Nivel del rival<select id="level">${T.AI_LADDER.map(l => `<option value="${l.level}" ${l.level === level.level ? 'selected' : ''}>${l.level}. ${l.name}</option>`).join('')}</select></label>
    <label>Puntos<select id="points">${[15, 30].map(n => `<option ${n === options.targetScore ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" id="flor" ${options.withFlor ? 'checked' : ''}> Con flor</label>
    <button id="start">Repartir</button></div>`;
    root.querySelector('#start').onclick = () => {
      level = T.getAiLadderLevel(+root.querySelector('#level').value);
      options = { targetScore: +root.querySelector('#points').value, withFlor: root.querySelector('#flor').checked };
      state = T.createMatch(options); said = ''; notes = []; pause = null; draw(); turn();
    };
  }
  // cards and trick results of the hand in play, read from the event log
  function table(log) {
    let plays = [], results = [];
    for (const e of log) { if (e.type === 'HAND_STARTED') { plays = []; results = []; } if (e.type === 'CARD_PLAYED') plays.push(e); if (e.type === 'TRICK_RESOLVED') results.push(e.result); }
    return { plays, results };
  }
  const who = team => team === 'us' ? 'Ganaste' : 'La máquina ganó';
  function apply(action) {
    const before = state; state = T.reduce(state, action);
    const events = state.log.slice(before.log.length);
    if (action.playerId === AI && action.type !== 'PLAY_CARD') said = LABEL[action.type];
    else if (action.playerId === ME) said = '';
    for (const e of events) {
      if (e.type === 'ENVIDO_RESOLVED') notes.push(`${who(e.winner)} el envido${e.value ? ` con ${e.value}` : ''}: +${e.points}.`);
      if (e.type === 'FLOR_RESOLVED') notes.push(`${who(e.winner)} la flor: +${e.points}.`);
      if (e.type === 'FOLD') notes.push(e.playerId === ME ? 'Te fuiste al mazo.' : 'La máquina se fue al mazo.');
      if (e.type === 'HAND_WON') notes.push(`${who(e.winner)} la mano: +${e.points}.`);
    }
    // keep the finished hand on screen until the player moves on
    if (events.some(e => e.type === 'HAND_WON' || e.type === 'MATCH_WON')) {
      const cut = events.findIndex(e => e.type === 'HAND_STARTED');
      pause = table([...before.log, ...events.slice(0, cut < 0 ? events.length : cut)]);
    }
  }
  function turn() {
    clearTimeout(timer);
    if (!alive || pause || state.matchWinner || T.currentPlayer(state) !== AI) return;
    timer = setTimeout(() => { if (!alive) return; apply(T.decideAiAction(state, AI, { params: level.params, search: level.search })); draw(); turn(); }, 750 + Math.random() * 600);
  }
  function draw() {
    const hand = state.hand, shown = pause || table(state.log), mine = !pause && !state.matchWinner && T.currentPlayer(state) === ME;
    const legal = mine ? T.legalActions(state) : [];
    const tricks = [0, 1, 2].map(i => {
      const pair = shown.plays.slice(i * 2, i * 2 + 2), r = shown.results[i];
      const of = id => pair.find(p => p.playerId === id);
      return `<div class="trick"><div class="slot">${of(AI) ? img(of(AI).card) : ''}</div><div class="slot">${of(ME) ? img(of(ME).card) : ''}</div><small>${r ? (r === 'us' ? 'Tuya' : r === 'them' ? 'Suya' : 'Parda') : ''}</small></div>`;
    }).join('');
    const aiCards = pause ? 0 : (hand.hands[AI] || []).length, myCards = pause ? [] : hand.hands[ME] || [];
    const envido = pause ? '' : `Tu envido: ${T.envidoValue(hand.dealt[ME])}. ${hand.mano === ME ? 'Eres mano.' : 'La máquina es mano.'}`;
    const end = state.matchWinner ? (state.matchWinner === 'us' ? 'Ganaste el partido.' : 'Ganó la máquina.') : '';
    root.innerHTML = `<div class="score">Tú ${state.scores.us}   ·   Máquina ${state.scores.them}   ·   a ${state.config.targetScore}</div>
    <p class="says" role="status">${said ? `La máquina (${level.name}): «${said}»` : ''}</p>
    <div class="hand ai">${back.repeat(aiCards)}</div>
    <div class="felt">${tricks}</div>
    <p class="notes" role="status">${notes.slice(-3).join(' ')} <b>${end}</b></p>
    <div class="hand mine">${myCards.map((c, i) => `<button class="play" data-i="${i}" ${legal.some(a => a.type === 'PLAY_CARD' && a.card.rank === c.rank && a.card.suit === c.suit) ? '' : 'disabled'}>${img(c)}</button>`).join('')}</div>
    <p class="hint">${envido}</p>
    <div class="calls">${legal.filter(a => a.type !== 'PLAY_CARD').map(a => `<button data-a="${a.type}">${LABEL[a.type]}</button>`).join('')}
    ${pause && !state.matchWinner ? '<button id="next">Siguiente mano</button>' : ''}${state.matchWinner ? '<button id="new">Otro partido</button>' : ''}<button id="menu">Cambiar nivel</button></div>`;
    root.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { apply({ type: 'PLAY_CARD', playerId: ME, card: myCards[+b.dataset.i] }); draw(); turn(); });
    root.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { apply({ type: b.dataset.a, playerId: ME }); draw(); turn(); });
    const next = root.querySelector('#next'); if (next) next.onclick = () => { pause = null; notes = []; said = ''; draw(); turn(); };
    const again = root.querySelector('#new'); if (again) again.onclick = lobby;
    root.querySelector('#menu').onclick = lobby;
  }
  lobby();
  return { dom: true, dispose() { alive = false; clearTimeout(timer); }, debug: () => state && ({ scores: state.scores, winner: state.matchWinner, hand: state.handNumber, level: level.level, simulations: level.search?.simulations }) };
}
