import ShowAlertActivation from "@/components/show-alert-activation";
import AdminLicenseModal from "@/components/admin-license-modal";
import { CONTACT_INFO } from "@/constants/constants";
import { EXPIRY_WARNING_DAYS } from "@/constants/license";
import { ActivationResult, LockReason } from "@/interface/license/license";
import { activateWithToken, refreshLicense } from "@/services/license/manager";
import { buildIdentifierMessage } from "@/services/license/issue";
import { useLicenseStore } from "@/stores/license.store";
import { readClipboard, shareText, writeClipboard } from "@/services/license/clipboard";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export const LOCK_MESSAGES: Record<LockReason, string> = {
  "no-token": "Envoyez votre identifiant à l'assistance pour recevoir votre lien d'activation.",
  invalid: "Le jeton enregistré est invalide. Demandez un nouveau lien d'activation.",
  "wrong-device": "Ce jeton a été émis pour un autre appareil. Demandez un lien pour cet identifiant.",
  expired: "Votre abonnement est terminé. Envoyez votre identifiant pour le renouveler.",
  clock: "La date de l'appareil est incorrecte (elle a reculé). Corrigez-la, ou activez avec un nouveau lien.",
  "not-configured": "Licence non configurée : lancez « npm run license:init » puis reconstruisez l'application.",
};

export const ACTIVATION_MESSAGES: Record<Exclude<ActivationResult, "ok">, string> = {
  empty: "Collez d'abord le jeton reçu.",
  invalid: "Jeton invalide : copiez le message complet reçu.",
  "wrong-device": "Ce jeton est destiné à un autre appareil.",
  expired: "Ce jeton est déjà expiré.",
  outdated: "Un jeton plus récent est déjà enregistré.",
  "not-configured": "Licence non configurée dans cette version de l'application.",
};

/**
 * Bloque toute l'application tant qu'il n'y a pas de jeton valide, et alerte les derniers jours.
 * Monté une seule fois dans le layout racine : couvre tous les écrans.
 */
export default function LicenseGate() {
  const loaded = useLicenseStore((s) => s.loaded);
  const evaluation = useLicenseStore((s) => s.evaluation);
  const deviceId = useLicenseStore((s) => s.deviceId);

  const [tokenText, setTokenText] = useState("");
  const [error, setError] = useState("");
  const [adminOpen, setAdminOpen] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [activating, setActivating] = useState(false);
  const warned = useRef(false);

  useEffect(() => {
    refreshLicense();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshLicense();
    });
    return () => sub.remove();
  }, []);

  // Alerte « bientôt terminé » : une fois par lancement.
  useEffect(() => {
    if (
      evaluation?.status === "active" &&
      evaluation.daysLeft <= EXPIRY_WARNING_DAYS &&
      !warned.current
    ) {
      warned.current = true;
      setShowWarning(true);
    }
  }, [evaluation]);

  const activate = async (text: string) => {
    if (activating) return;
    setError("");
    setActivating(true);
    try {
      // Laisse l'indicateur s'afficher avant la vérification (instantanée sinon).
      await new Promise((resolve) => setTimeout(resolve, 400));
      const result = await activateWithToken(text);
      if (result === "ok") {
        setTokenText("");
        return;
      }
      setError(ACTIVATION_MESSAGES[result]);
    } finally {
      setActivating(false);
    }
  };

  const handlePasteAndActivate = async () => {
    // Presse-papiers refusé (navigateur) : on utilise le texte déjà collé dans le champ.
    if (activating) return;
    const clip = await readClipboard();
    const text = clip ?? tokenText;
    if (clip === null && !text.trim()) {
      setError("Presse-papiers inaccessible : collez le message dans le champ, puis touchez Activer.");
      return;
    }
    setTokenText(text);
    await activate(text);
  };

  const handleShareId = async () => {
    const result = await shareText(buildIdentifierMessage(deviceId));
    if (result === "copied") Alert.alert("Copié", "Partage indisponible : identifiant copié.");
    if (result === "failed") setError("Partage impossible : copiez l'identifiant à la main.");
  };

  const handleCopyId = async () => {
    const ok = await writeClipboard(deviceId);
    if (ok) Alert.alert("Copié", "Identifiant copié.");
    else setError("Copie impossible : sélectionnez l'identifiant et copiez-le à la main.");
  };

  // Évite d'afficher l'app une fraction de seconde avant l'évaluation.
  if (!loaded) return <View style={styles.cover} />;
  if (evaluation?.status === "active" && showWarning) {
    return <ShowAlertActivation daysLeft={evaluation.daysLeft} onClose={() => setShowWarning(false)} />;
  }
  if (evaluation?.status !== "locked") return null;

  // En développement, une licence non configurée ne bloque pas le travail ; en production, si.
  if (evaluation.reason === "not-configured" && __DEV__) return null;

  return (
    <Modal visible animationType="fade" onRequestClose={() => {}}>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Appui long : ouvre le mode admin (protégé par la phrase secrète). */}
          <TouchableOpacity activeOpacity={1} onLongPress={() => setAdminOpen(true)}>
            <Text style={styles.title}>Application non activée</Text>
          </TouchableOpacity>
          <Text style={styles.reason}>{LOCK_MESSAGES[evaluation.reason]}</Text>

          <Text style={styles.label}>Votre identifiant</Text>
          <Text selectable style={styles.deviceId}>
            {deviceId}
          </Text>
          <View style={styles.row}>
            <TouchableOpacity style={styles.primary} onPress={handleShareId}>
              <Text style={styles.primaryText}>Partager mon identifiant</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondary} onPress={handleCopyId}>
              <Text style={styles.secondaryText}>Copier</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, styles.section]}>Jeton d&apos;activation reçu</Text>
          <TextInput
            style={styles.tokenInput}
            placeholder="Collez ici le message ou le jeton reçu"
            placeholderTextColor="#545C7A"
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            value={tokenText}
            onChangeText={(t) => {
              setTokenText(t);
              setError("");
            }}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {activating && (
            <View style={styles.progress}>
              <ActivityIndicator color="#F97316" />
              <Text style={styles.progressText}>Vérification du jeton, patientez…</Text>
            </View>
          )}
          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.primary, activating && styles.disabled]}
              onPress={handlePasteAndActivate}
              disabled={activating}
            >
              <Text style={styles.primaryText}>Coller et activer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondary, activating && styles.disabled]}
              onPress={() => activate(tokenText)}
              disabled={activating}
            >
              <Text style={styles.secondaryText}>Activer</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.contact}>
            <Text style={styles.contactTitle}>Assistance {CONTACT_INFO.appName}</Text>
            <Text style={styles.contactText}>Téléphone : {CONTACT_INFO.phone}</Text>
            <Text style={styles.contactText}>WhatsApp : {CONTACT_INFO.whatsapp}</Text>
            <Text style={styles.contactText}>Mail : {CONTACT_INFO.email}</Text>
          </View>
        </ScrollView>
      </View>
      <AdminLicenseModal visible={adminOpen} onClose={() => setAdminOpen(false)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#0C1224",
    zIndex: 9999,
  },
  screen: { flex: 1, backgroundColor: "#0C1224" },
  content: { padding: 18, paddingTop: 70 },
  title: { fontSize: 24, fontWeight: "800", color: "#F4F6FF", marginBottom: 9 },
  reason: { color: "#B7BFD8", fontSize: 14, lineHeight: 21, marginBottom: 18 },
  label: {
    fontWeight: "700",
    color: "#7A83A2",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  section: { marginTop: 18 },
  deviceId: {
    fontSize: 26,
    fontWeight: "800",
    color: "#FB923C",
    letterSpacing: 1,
    marginBottom: 11,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  primary: {
    backgroundColor: "#F97316",
    paddingVertical: 11,
    paddingHorizontal: 17,
    borderRadius: 5,
  },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  secondary: {
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingVertical: 11,
    paddingHorizontal: 17,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.10)",
  },
  secondaryText: { color: "#B7BFD8", fontSize: 15, fontWeight: "700" },
  tokenInput: {
    backgroundColor: "#1B2342",
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    padding: 11,
    minHeight: 90,
    color: "#F4F6FF",
    fontSize: 13,
    textAlignVertical: "top",
    marginBottom: 9,
  },
  error: { color: "#F43F5E", fontSize: 13, marginBottom: 9 },
  progress: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 9 },
  progressText: { color: "#7A83A2", fontSize: 13, flex: 1 },
  disabled: { opacity: 0.5 },
  contact: { marginTop: 27, gap: 3 },
  contactTitle: { color: "#B7BFD8", fontWeight: "700", marginBottom: 3 },
  contactText: { color: "#7A83A2", fontSize: 13 },
});
