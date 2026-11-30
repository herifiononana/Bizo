/**
 * Initialisation de la licence — à lancer UNE SEULE FOIS par toi, sur ton PC : `npm run license:init`
 *
 * Demande ta phrase secrète, en dérive la clé publique, et écrit la clé publique + le sel
 * dans constants/license.ts. La phrase n'est jamais enregistrée ni affichée.
 *
 * Option : `npm run license:init -- --wordlist chemin/liste.txt` propose 3 mots tirés au hasard
 * dans une liste (un mot par ligne ; une liste Diceware de 7776 mots est recommandée).
 */
import { randomBytes, randomInt } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { bytesToBase64Url, deriveKeyPair, normalizePhrase } from "../services/license/crypto";

const CONSTANTS_FILE = new URL("../constants/license.ts", import.meta.url);

// Une seule interface readline pour toutes les questions (sinon l'entrée redirigée est perdue).
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
let muted = false;
const writeOutput = (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput.bind(rl);
(rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
  if (!muted) writeOutput(text);
};

// Les lignes saisies sont mises en file : une entrée redirigée arrive d'un bloc, avant la 2e question.
const queue: string[] = [];
const waiting: ((line: string) => void)[] = [];
rl.on("line", (line) => (waiting.shift() ?? ((l: string) => queue.push(l)))(line));

// Saisie masquée : la phrase ne s'affiche pas à l'écran.
const ask = (question: string) =>
  new Promise<string>((resolve) => {
    process.stdout.write(question);
    muted = true;
    const done = (line: string) => {
      muted = false;
      process.stdout.write("\n");
      resolve(line);
    };
    const next = queue.shift();
    if (next !== undefined) done(next);
    else waiting.push(done);
  });

const suggestWords = (file: string) => {
  const words = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/).pop() ?? "")
    .filter(Boolean);
  const picked = Array.from({ length: 3 }, () => words[randomInt(words.length)]);
  console.log(`\nListe de ${words.length} mots → 3 mots ≈ ${(3 * Math.log2(words.length)).toFixed(1)} bits.`);
  console.log(`Proposition : ${picked.join(" ")}\n`);
};

const main = async () => {
  const wordlistIndex = process.argv.indexOf("--wordlist");
  if (wordlistIndex !== -1) suggestWords(process.argv[wordlistIndex + 1]);

  const phrase = normalizePhrase(await ask("Phrase secrète (3 mots, notée sur papier) : "));
  const confirmation = normalizePhrase(await ask("Retapez-la pour confirmer : "));
  if (!phrase || phrase !== confirmation) {
    console.error("\nLes deux saisies ne correspondent pas. Rien n'a été modifié.");
    process.exit(1);
  }
  if (phrase.split(" ").length < 3) {
    console.error("\nAu moins 3 mots sont requis. Rien n'a été modifié.");
    process.exit(1);
  }

  const salt = bytesToBase64Url(randomBytes(16));
  console.log("\nCalcul en cours…");
  const { publicKey } = await deriveKeyPair(phrase, salt);

  const source = readFileSync(CONSTANTS_FILE, "utf8")
    .replace(/export const LICENSE_SALT = ".*";/, `export const LICENSE_SALT = "${salt}";`)
    .replace(/export const LICENSE_PUBLIC_KEY = ".*";/, `export const LICENSE_PUBLIC_KEY = "${publicKey}";`);
  writeFileSync(CONSTANTS_FILE, source);

  console.log("\n✅ constants/license.ts mis à jour (clé publique + sel).");
  console.log("Reconstruisez l'APK. Gardez votre phrase : elle ne peut pas être récupérée.");
  rl.close();
};

main();
