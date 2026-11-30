import {
  CLOCK_TOLERANCE_MS,
  LICENSE_PUBLIC_KEY,
  LICENSE_TOKEN_VERSION,
} from "@/constants/license";
import { LicenseEvaluation } from "@/interface/license/license";
import { verifyToken } from "./crypto";

const MS_PER_DAY = 86_400_000;

/**
 * Décide si l'app est utilisable. Pure : tout vient des arguments.
 * - le jeton est revérifié (signature) à chaque évaluation : modifier le stockage ne sert à rien ;
 * - `maxSeen` est la date la plus récente déjà observée : une horloge qui recule bloque l'app.
 */
export const evaluateLicense = ({
  token,
  deviceId,
  now,
  maxSeen,
  publicKey = LICENSE_PUBLIC_KEY,
}: {
  token: string | null;
  deviceId: string;
  now: number;
  maxSeen: number;
  publicKey?: string;
}): LicenseEvaluation => {
  if (!publicKey) return { status: "locked", reason: "not-configured" };
  if (now < maxSeen - CLOCK_TOLERANCE_MS) return { status: "locked", reason: "clock" };
  if (!token) return { status: "locked", reason: "no-token" };

  const payload = verifyToken(token, publicKey);
  if (!payload || payload.v !== LICENSE_TOKEN_VERSION) {
    return { status: "locked", reason: "invalid" };
  }
  if (payload.d !== deviceId) return { status: "locked", reason: "wrong-device" };
  if (now > payload.e) return { status: "locked", reason: "expired" };

  return {
    status: "active",
    validUntil: payload.e,
    daysLeft: Math.ceil((payload.e - now) / MS_PER_DAY),
    issuedAt: payload.i,
  };
};
