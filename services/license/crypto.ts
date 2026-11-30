// Cryptographie de la licence — pur TypeScript (aucun import React Native) pour être
// réutilisable par le script `tools/init-license.ts`.
import { LicensePayload } from "@/interface/license/license";
import { scrypt } from "scrypt-js";
import nacl from "tweetnacl";
import { SCRYPT_PARAMS } from "../../constants/license";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export const bytesToBase64Url = (bytes: Uint8Array): string => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
};

export const base64UrlToBytes = (text: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    buffer = (buffer << 6) | B64.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return new Uint8Array(bytes);
};

// Les chaînes signées (JSON de nombres + identifiant, base64url) sont toujours en ASCII.
const asciiBytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0) & 255);

const utf8Bytes = (text: string) => new TextEncoder().encode(text);

/**
 * Normalise la phrase pour que « Cheval  Lampe-Orage » et « cheval lampe orage » donnent la même clé :
 * minuscules, sans accents, séparateurs (espaces, tirets, underscores) ramenés à un espace.
 */
export const normalizePhrase = (phrase: string): string =>
  phrase
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s\-_]+/g, " ")
    .trim();

export type KeyPair = { publicKey: string; secretKey: Uint8Array };

/** Dérive la paire de clés Ed25519 de la phrase secrète. Lent exprès (scrypt) : ralentit les essais d'un attaquant. */
export const deriveKeyPair = async (
  phrase: string,
  salt: string,
  onProgress?: (progress: number) => void
): Promise<KeyPair> => {
  const saltBytes = base64UrlToBytes(salt);
  if (!saltBytes?.length) throw new Error("Sel de licence manquant ou invalide");

  const { N, r, p, dkLen } = SCRYPT_PARAMS;
  const seed = await scrypt(
    utf8Bytes(normalizePhrase(phrase)),
    saltBytes,
    N,
    r,
    p,
    dkLen,
    onProgress
  );
  const pair = nacl.sign.keyPair.fromSeed(seed);
  return { publicKey: bytesToBase64Url(pair.publicKey), secretKey: pair.secretKey };
};

/** Jeton = `payload.signature` (base64url). La signature couvre le texte base64url du payload. */
export const signToken = (payload: LicensePayload, secretKey: Uint8Array): string => {
  const body = bytesToBase64Url(asciiBytes(JSON.stringify(payload)));
  const signature = nacl.sign.detached(asciiBytes(body), secretKey);
  return `${body}.${bytesToBase64Url(signature)}`;
};

/** Vérifie la signature et la forme du contenu. Renvoie null si le jeton est invalide. */
export const verifyToken = (
  token: string,
  publicKey: string
): LicensePayload | null => {
  try {
    const [body, signature, ...rest] = token.trim().split(".");
    const publicBytes = base64UrlToBytes(publicKey);
    const signatureBytes = signature ? base64UrlToBytes(signature) : null;
    if (!body || rest.length || !publicBytes?.length || !signatureBytes) return null;
    if (!nacl.sign.detached.verify(asciiBytes(body), signatureBytes, publicBytes)) {
      return null;
    }

    const bodyBytes = base64UrlToBytes(body);
    if (!bodyBytes) return null;
    const payload = JSON.parse(String.fromCharCode(...bodyBytes)) as LicensePayload;
    const valid =
      typeof payload.v === "number" &&
      typeof payload.d === "string" &&
      Number.isFinite(payload.e) &&
      Number.isFinite(payload.i);
    return valid ? payload : null;
  } catch {
    return null;
  }
};

/** Extrait un jeton d'un texte collé : jeton seul, lien `bizo://activate?token=…` ou message complet. */
export const extractToken = (text: string): string | null =>
  text.match(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{40,}/)?.[0] ?? null;
