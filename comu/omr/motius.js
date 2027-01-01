// ═══════════════════════════════════════════════════════════════════════
// comu/omr/motius.js — Per què cal que algú miri una resposta llegida.
//
// Un motiu és una suma de bits; 0 vol dir que la lectura és segura. Fins al
// 32 els posa lector.c i els altres, marques.js.
// ═══════════════════════════════════════════════════════════════════════

export const INSEGURA = 1; //     la probabilitat no arriba al 99 %
export const ANULLADA = 2; //     una casella plena i cap creu nova
export const DIVERSES = 4; //     més d'una marca
export const FLUIXA = 8; //       molt més clara que les altres marques de l'alumne
export const FORA = 16; //        hi ha tinta en una casella que no compta
export const NO_ES_CLARA = 32; // una casella no se sap si és plena o té una creu gruixuda
export const RATLLA = 64; //      la marca triada és una sola ratlla, o un traç que ve de fora
export const ESBORRAT = 128; //   l'escaneig ha perdut traços, i potser també en aquesta fila
/** Dubte poc important: segurament s'ha llegit bé, i només es consulta si el professor vol. L'objectiu és
    preguntar al voltant d'un 1 % de les respostes, i un 1 % més de poc importants. */
export const LLEU = 512;

/** De més a menys important, amb el text que s'ensenya. */
const TEXTOS = [
  [DIVERSES, 'Hi ha més d’una resposta marcada.'],
  [ANULLADA, 'Hi ha una casella anul·lada i cap resposta nova.'],
  [FLUIXA, 'La marca és molt fluixa.'],
  [NO_ES_CLARA, 'Hi ha una casella que no és clara.'],
  [RATLLA, 'Només s’hi veu una ratlla, no una creu.'],
  [FORA, 'Hi ha tinta en una casella que no compta.'],
  [ESBORRAT, 'L’escaneig és en blanc i negre pur i s’hi han perdut traços: mira el paper.'],
  [INSEGURA, 'El lector no n’està prou segur.'],
];
/** Els dos motius més importants. Que el lector no n'estigui segur només es diu si no n'hi ha cap altre. */
export const textMotiu = (m) =>
  TEXTOS.filter(([bit]) => ((m & ~LLEU) === INSEGURA ? INSEGURA : m & ~INSEGURA) & bit)
    .slice(0, 2)
    .map(([, text]) => text)
    .join(' ');
