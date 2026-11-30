import { LICENSE_PUBLIC_KEY, LICENSE_TOKEN_VERSION } from "@/constants/license";
import { ActivationResult } from "@/interface/license/license";
import { useLicenseStore } from "@/stores/license.store";
import { extractToken, verifyToken } from "./crypto";
import { evaluateLicense } from "./evaluate";
import {
  getDeviceId,
  getMaxSeen,
  getStoredToken,
  saveMaxSeen,
  saveToken,
} from "./storage";

const evaluate = async () => {
  const store = useLicenseStore.getState();
  const deviceId = store.deviceId || (await getDeviceId());
  const now = Date.now();
  const maxSeen = await getMaxSeen();
  const evaluation = evaluateLicense({
    token: await getStoredToken(),
    deviceId,
    now,
    maxSeen,
  });

  // On ne fait avancer la date de référence que si l'horloge n'a pas reculé.
  if (!(evaluation.status === "locked" && evaluation.reason === "clock") && now > maxSeen) {
    await saveMaxSeen(now);
  }
  store.set({ loaded: true, deviceId, evaluation });
};

/** À appeler au démarrage et au retour au premier plan. */
export const refreshLicense = async () => {
  try {
    await evaluate();
  } catch (err) {
    console.error("Erreur refreshLicense :", err);
    // En cas d'échec de lecture on verrouille plutôt que d'ouvrir l'app.
    useLicenseStore.getState().set({
      loaded: true,
      evaluation: { status: "locked", reason: "invalid" },
    });
  }
};

/**
 * Active l'app avec un texte collé (jeton, lien ou message). Un jeton plus ancien que celui déjà
 * enregistré est refusé ; un plus récent remplace l'ancien, même si sa date de fin est antérieure.
 */
export const activateWithToken = async (text: string): Promise<ActivationResult> => {
  if (!LICENSE_PUBLIC_KEY) return "not-configured";
  const token = extractToken(text);
  if (!token) return text.trim() ? "invalid" : "empty";

  const payload = verifyToken(token, LICENSE_PUBLIC_KEY);
  if (!payload || payload.v !== LICENSE_TOKEN_VERSION) return "invalid";

  const deviceId = useLicenseStore.getState().deviceId || (await getDeviceId());
  if (payload.d !== deviceId) return "wrong-device";
  if (Date.now() > payload.e) return "expired";

  const current = await getStoredToken();
  const currentPayload = current ? verifyToken(current, LICENSE_PUBLIC_KEY) : null;
  if (currentPayload && payload.i < currentPayload.i) return "outdated";

  await saveToken(token);
  // Un jeton valide remet la date de référence à maintenant : sort d'un blocage d'horloge légitime.
  await saveMaxSeen(Date.now());
  await refreshLicense();
  return "ok";
};
