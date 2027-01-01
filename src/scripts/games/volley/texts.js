import { keyName } from './keys.js';

const capital = text => text[0].toUpperCase() + text.slice(1);
const deviceOf = (touchScreen, keys) => (touchScreen
  ? { hit: 'Golpear', strike: 'Toca Golpear', lift: 'Toca Levantar', set: 'Levantar', jump: 'Saltar', dive: 'Plancha', hold: 'mantén Golpear', press: 'Toca' }
  : { hit: 'clic', strike: 'Haz clic', lift: 'Haz clic derecho', set: 'clic derecho', jump: keyName(keys.jump), dive: keyName(keys.dive), hold: 'mantén clic', press: 'Pulsa' });

export const REASONS = { floor: 'Cayó en la arena.', out: 'Fuera.', ace: 'Saque directo.', touches: 'Cuatro toques.', under: 'Pasó por debajo de la red.', toss: 'El saque se quedó en el aire.' };
export const DRILLS = { serve: 'Saque', receive: 'Recepción', spike: 'Remate' };
export const MASTERY = {
  serve: ['serve', 4], charging: ['serve', 4], serveJump: ['jump', 2], toss: ['jump', 4], leave: ['pass', 12], now: ['pass', 8], run: ['pass', 8], first: ['pass', 10],
  dive: ['dive', 3], down: ['dive', 3], approach: ['spike', 5], air: ['spike', 5], block: ['block', 3], dance: ['dance', 3]
};
export const SKILL_OF = { bump: 'pass', finger: 'pass', set: 'pass', dig: 'pass', spike: 'spike', tip: 'spike', block: 'block', dive: 'dive', serve: 'serve' };

export function makeTexts(touchScreen, keys) {
  const { hit, strike, lift, set, jump, dive, hold, press } = deviceOf(touchScreen, keys);
  return {
    hints: {
      serve: `${capital(hold)} y suelta en la zona verde`, serveJump: `${jump}: saque en salto`, charging: 'Suelta en la zona verde', toss: `${strike} al cerrarse el círculo`,
      leave: 'Va fuera: déjala caer', now: `¡Ahora! ${capital(hit)}`, run: 'Corre a la marca', dive: `¡No llegas! ${dive}`, down: 'Arriba, sigue el punto',
      first: `${capital(hit)}: pasarla. ${capital(set)}: levantarla`, approach: `${jump} y remata con ${hit}`, air: touchScreen ? 'Golpear: remate. Finta: corta' : 'Clic: remate. Clic derecho: finta', block: `${jump}: bloquear`, dance: 'Muévete para volver a jugar'
    },
    lessons: [
      { title: '1 de 4: saque', text: `${capital(hold)} y suelta cuando la barra llegue a la zona verde.` },
      { title: '2 de 4: recibir', text: `${touchScreen ? 'Arrastra la palanca Mover hasta la marca' : 'Corre hacia la marca'}. ${strike} cuando el círculo se cierre sobre la pelota.` },
      { title: '3 de 4: levantar', text: `Ponte debajo. ${lift} y la pelota sube cerca de la red.` },
      { title: '4 de 4: rematar', text: `Corre hacia la marca junto a la red, salta con ${jump} y remata con ${hit}.` }
    ],
    drills: {
      serve: `${capital(hold)} y suelta en verde, o usa ${jump} para el saque en salto.`, receive: `${strike} cuando el círculo se cierre. Cada acierto seguido la hace más difícil.`, spike: `Corre a la marca, salta con ${jump} y remata con ${hit}.`
    },
    help: touchScreen ? [
      ['Palanca Mover', 'Arrástrala hacia donde quieras ir'], ['El otro lado', 'Arrastra para mirar: tu tiro va hacia donde miras, más largo si miras arriba'], ['Golpear', 'Recibir, rematar en el aire y sacar'], ['Levantar', 'Subirla cerca de la red. En el aire, finta'],
      ['Saltar', 'Rematar arriba. En la red, bloqueas. Al sacar, saque en salto'], ['Plancha', 'Te tiras a salvar la pelota'], ['Bocadillo', 'Abre los bailes y, en línea, los mensajes rápidos. Se baila entre puntos'], ['Pausa', 'Reiniciar, ajustes y salir']
    ] : [
      [['forward', 'left', 'back', 'right'].map(action => keyName(keys[action])).join(' '), 'Moverte'], ['Ratón o flechas', 'Mirar: tu tiro va hacia donde miras, más largo si miras arriba'], [`Clic o ${keyName(keys.hit)}`, 'Golpear, rematar en el aire y sacar'], [`Clic derecho o ${keyName(keys.set)}`, 'Levantarla cerca de la red. En el aire, finta'],
      [`${jump} o rueda`, 'Saltar. En la red, bloqueas. Al sacar, saque en salto'], [`${dive} o clic de rueda`, 'Plancha: te tiras a salvar la pelota'], [`1 a 6, o mantén ${keyName(keys.gesture)} o el botón lateral de atrás`, 'En línea, mensajes rápidos: elige moviendo el ratón y suelta'], [`Mantén ${keyName(keys.emote)} o el botón lateral de delante`, 'Bailes, entre puntos: elige con el ratón y suelta, o pulsa 1 a 9, 0, Q o E'], [`Esc o ${keyName(keys.pause)}`, 'Pausa: reiniciar, ajustes y salir']
    ],
    passed: '¡Bien hecho!', failed: 'Casi. Va otra vez.', finished: 'Tutorial completo. Ya puedes jugar un partido.'
  };
}
