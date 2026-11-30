// Valeurs PUBLIQUES de la licence : générées par `npm run license:init` (ne jamais y mettre la phrase secrète).
// Tant qu'elles sont vides, l'app construite en production reste verrouillée.
export const LICENSE_SALT = "r7Ob0LVWeSePCudaFV4ypw";
export const LICENSE_PUBLIC_KEY = "-4Sd7RsrnHZfGwXMWn_ntJs5fGoBRkUQooNIhrhGW5U";

// Paramètres de dérivation scrypt de la phrase secrète (mémoire ≈ 128 · N · r octets = 32 Mo).
// Modifier ces valeurs change la clé : relancer `npm run license:init` et rééditer tous les jetons.
export const SCRYPT_PARAMS = { N: 32768, r: 8, p: 1, dkLen: 32 } as const;

export const LICENSE_TOKEN_VERSION = 1;

// Alerte d'abonnement bientôt terminé : nombre de jours avant la fin.
export const EXPIRY_WARNING_DAYS = 2;

// Tolérance de recul d'horloge avant de bloquer (ms).
export const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;
