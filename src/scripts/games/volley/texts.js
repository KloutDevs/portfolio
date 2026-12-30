const DEVICES = {
  mouse: { hit: 'clic', strike: 'Haz clic', lift: 'Haz clic derecho', set: 'clic derecho', jump: 'Espacio', dive: 'Mayús', hold: 'mantén clic', press: 'Pulsa' },
  touch: { hit: 'Golpear', strike: 'Toca Golpear', lift: 'Toca Levantar', set: 'Levantar', jump: 'Saltar', dive: 'Plancha', hold: 'mantén Golpear', press: 'Toca' }
};
const capital = text => text[0].toUpperCase() + text.slice(1);

export const REASONS = { floor: 'Cayó en la arena.', out: 'Fuera.', ace: 'Saque directo.', touches: 'Cuatro toques.', under: 'Pasó por debajo de la red.', toss: 'El saque se quedó en el aire.' };

export function makeTexts(touchScreen) {
  const { hit, strike, lift, set, jump, dive, hold, press } = DEVICES[touchScreen ? 'touch' : 'mouse'];
  return {
    serve: `Te toca sacar: ${hold} y suelta en la zona verde. ${press} ${jump} para sacar en salto`,
    charging: 'Suelta en la zona verde', toss: `${strike} cuando el círculo se cierre`,
    leave: 'Va fuera: puedes dejarla caer', now: `¡Ahora! ${capital(hit)}`, run: 'Corre hacia la marca', dive: `¡No llegas! ${press} ${dive} para tirarte`, down: 'Arriba, que sigue el punto',
    first: `Usa ${hit} para pasarla o ${set} para levantarla`, approach: `Salta con ${jump} y remata con ${hit}`, air: touchScreen ? 'Golpear remata, Finta la deja corta' : 'Clic remata, clic derecho la deja corta', block: `${press} ${jump} para bloquear`,
    lessons: [
      { title: '1 de 4: saque', text: `${capital(hold)} y suelta cuando la barra llegue a la zona verde.` },
      { title: '2 de 4: recibir', text: `Corre hacia la marca. ${strike} cuando el círculo se cierre sobre la pelota.` },
      { title: '3 de 4: levantar', text: `Ponte debajo. ${lift} y la pelota sube cerca de la red.` },
      { title: '4 de 4: rematar', text: `Corre hacia la marca junto a la red, salta con ${jump} y remata con ${hit}.` }
    ],
    passed: '¡Bien hecho!', failed: 'Casi. Va otra vez.', finished: 'Tutorial completo. Ya puedes jugar un partido.'
  };
}
