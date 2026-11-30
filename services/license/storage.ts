import {
  DEVICE_ID_KEY,
  LICENSE_CLOCK_KEY,
  LICENSE_TOKEN_KEY,
} from "@/constants/key-storage";
import { getData, saveData } from "@/storage";

// Alphabet sans caractères ambigus (0/O, 1/I) : l'identifiant se dicte ou se recopie sans erreur.
const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

// L'identifiant n'est pas un secret (la sécurité repose sur la signature du jeton) :
// si le module natif manque (Expo Go, web), on retombe sur Math.random.
const randomBytes = (length: number): Uint8Array => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getRandomBytes } = require("expo-crypto") as typeof import("expo-crypto");
    return getRandomBytes(length);
  } catch {
    return Uint8Array.from({ length }, () => Math.floor(Math.random() * 256));
  }
};

const generateDeviceId = () => {
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
  return `BZ-${chars.slice(0, 4)}-${chars.slice(4)}`;
};

export const getDeviceId = async (): Promise<string> => {
  const stored = await getData(DEVICE_ID_KEY);
  if (typeof stored === "string" && stored) return stored;
  const created = generateDeviceId();
  await saveData(DEVICE_ID_KEY, created);
  return created;
};

export const getStoredToken = async (): Promise<string | null> =>
  (await getData(LICENSE_TOKEN_KEY)) ?? null;

export const saveToken = (token: string) => saveData(LICENSE_TOKEN_KEY, token);

export const getMaxSeen = async (): Promise<number> =>
  Number(await getData(LICENSE_CLOCK_KEY)) || 0;

export const saveMaxSeen = (time: number) => saveData(LICENSE_CLOCK_KEY, time);
