// Copies the card art from a local folder (TRUCARDO_CARDS). It is not part of this repository.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';

const from = process.env.TRUCARDO_CARDS;
const to = new URL('../src/assets/cards/', import.meta.url).pathname;
mkdirSync(to, { recursive: true });
if (from && existsSync(from)) for (const name of readdirSync(from)) if (/^card_.*\.webp$/.test(name)) cpSync(`${from}/${name}`, `${to}/${name}`);
