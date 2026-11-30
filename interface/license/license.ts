// Contenu signé d'un jeton d'activation.
export interface LicensePayload {
  v: number; // version du format
  d: string; // identifiant de l'appareil autorisé
  e: number; // fin de l'abonnement (timestamp ms, fin de journée locale)
  i: number; // date d'émission (timestamp ms) : sert à refuser un ancien jeton rejoué
}

export type LockReason =
  | "no-token"
  | "invalid"
  | "wrong-device"
  | "expired"
  | "clock"
  | "not-configured";

export type LicenseEvaluation =
  | { status: "active"; validUntil: number; daysLeft: number; issuedAt: number }
  | { status: "locked"; reason: LockReason };

export type ActivationResult =
  | "ok"
  | "invalid"
  | "wrong-device"
  | "expired"
  | "outdated"
  | "not-configured"
  | "empty";
