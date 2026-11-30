import {
  LICENSE_SALT,
  LICENSE_TOKEN_VERSION,
} from "@/constants/license";
import { CONTACT_INFO } from "@/constants/constants";
import { deriveKeyPair, KeyPair, signToken } from "./crypto";

const DEVICE_ID_PATTERN = /^BZ-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

// Tolère la saisie en minuscules, sans tirets ou avec espaces autour.
export const normalizeDeviceId = (text: string): string | null => {
  const compact = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const match = compact.match(/^BZ([A-Z2-9]{4})([A-Z2-9]{4})$/);
  const id = match ? `BZ-${match[1]}-${match[2]}` : null;
  return id && DEVICE_ID_PATTERN.test(id) ? id : null;
};

/** Analyse « JJ/MM/AAAA » ; renvoie la fin de cette journée (heure locale), ou null si invalide. */
export const parseEndDate = (text: string): number | null => {
  const match = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day, 23, 59, 59, 999);
  const valid =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return valid ? date.getTime() : null;
};

export const formatDate = (time: number) =>
  new Date(time).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

// Date du jour + `days` jours au format JJ/MM/AAAA (boutons de raccourci).
export const dateInDays = (days: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return formatDate(d.getTime());
};

export const unlockAdmin = (phrase: string, onProgress?: (p: number) => void) =>
  deriveKeyPair(phrase, LICENSE_SALT, onProgress);

export const issueToken = (
  keyPair: KeyPair,
  deviceId: string,
  validUntil: number
): string =>
  signToken(
    { v: LICENSE_TOKEN_VERSION, d: deviceId, e: validUntil, i: Date.now() },
    keyPair.secretKey
  );

/** Message WhatsApp standard envoyé au client. */
/** Texte envoyé au client : le jeton seul (il le colle dans « Coller et activer »). */
export const buildActivationMessage = (token: string) => token;

export const buildIdentifierMessage = (deviceId: string) =>
  `Bonjour, je souhaite activer ${CONTACT_INFO.appName}. Mon identifiant : ${deviceId}`;
