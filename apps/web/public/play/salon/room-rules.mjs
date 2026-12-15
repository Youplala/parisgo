/* Règles communes au Worker et à la page des salons. */

// Sans I, L ni O, faciles à confondre à l’écrit : plus de six millions de codes.
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;
export const MAX_PLAYERS = 8;
export const NAME_LENGTH = 16;
export const MESSAGE_LENGTH = 200;
export const TIMERS = [30, 60, 120];
/** Une couleur par place, les plus distinctes d’abord. Le vert reste réservé au lieu de la photo. */
export const PLAYER_COLORS = ['#c8421a', '#2a6fd0', '#f2b632', '#6f3aa0', '#f08cb8', '#12303f', '#4fc1d8', '#a9b2b7'];
export const LIGHT_COLORS = new Set([2, 4, 6, 7]);

// Caractères de contrôle, espaces invisibles et inversions du sens de lecture.
const invisible = /[\p{Cc}\p{Cs}​‎‏‪-‮⁠-⁩﻿]/gu;
const clean = (value, length) => typeof value === 'string'
  ? [...value.normalize('NFC').replace(/\s+/g, ' ').replace(invisible, '').trim()].slice(0, length).join('').trim() : '';

export const cleanName = (value) => clean(value, NAME_LENGTH);
export const cleanMessage = (value) => clean(value, MESSAGE_LENGTH);

/** Accepte un code recopié en minuscules, avec des espaces ou des tirets. */
export function readCode(value) {
  const code = String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  return code.length === CODE_LENGTH && [...code].every((letter) => CODE_LETTERS.includes(letter)) ? code : null;
}

export function roomSettings(value) {
  const timer = TIMERS.includes(value?.timer) ? value.timer : 60;
  const arr = Number.isInteger(value?.arr) && value.arr >= 1 && value.arr <= 20 ? value.arr : 11;
  return { timer, area: value?.area === 'quartier' ? 'quartier' : 'paris', arr };
}
