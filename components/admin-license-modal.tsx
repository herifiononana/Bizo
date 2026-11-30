import { LICENSE_PUBLIC_KEY } from "@/constants/license";
import { KeyPair } from "@/services/license/crypto";
import {
  buildActivationMessage,
  dateInDays,
  issueToken,
  normalizeDeviceId,
  parseEndDate,
  unlockAdmin,
} from "@/services/license/issue";
import { readClipboard, shareText, writeClipboard } from "@/services/license/clipboard";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type Props = { visible: boolean; onClose: () => void };

type Step = "phrase" | "issue" | "result";

const QUICK_DURATIONS = [
  { label: "+30 j", days: 30 },
  { label: "+90 j", days: 90 },
  { label: "+1 an", days: 365 },
];

// Mode admin : la phrase secrète n'est jamais stockée ; la clé privée n'existe qu'en mémoire,
// le temps que cette fenêtre est ouverte.
export default function AdminLicenseModal({ visible, onClose }: Props) {
  const keyPair = useRef<KeyPair | null>(null);
  const [step, setStep] = useState<Step>("phrase");
  const [phrase, setPhrase] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [deviceId, setDeviceId] = useState("");
  const [endDate, setEndDate] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const close = () => {
    keyPair.current = null;
    setStep("phrase");
    setPhrase("");
    setDeviceId("");
    setEndDate("");
    setMessage("");
    setError("");
    onClose();
  };

  const handleUnlock = async () => {
    if (!LICENSE_PUBLIC_KEY) {
      setError("Clé publique non configurée : lancez « npm run license:init ».");
      return;
    }
    if (!phrase.trim()) return;
    setError("");
    Keyboard.dismiss();
    setProgress(0);
    setUnlocking(true);
    try {
      // Laisse l'écran se redessiner (bouton grisé + message) avant le calcul lourd.
      await new Promise((resolve) => setTimeout(resolve, 100));
      const pair = await unlockAdmin(phrase, (p) => setProgress(Math.round(p * 100)));
      if (pair.publicKey !== LICENSE_PUBLIC_KEY) {
        setError("Phrase incorrecte.");
        return;
      }
      keyPair.current = pair;
      setPhrase("");
      setStep("issue");
    } catch {
      setError("Impossible de déverrouiller le mode admin.");
    } finally {
      setUnlocking(false);
    }
  };

  const handlePaste = async () => {
    const clip = await readClipboard();
    if (clip === null) {
      setError("Presse-papiers inaccessible : collez l'identifiant à la main dans le champ.");
      return;
    }
    setDeviceId(clip);
    setError("");
  };

  const handleGenerate = () => {
    const id = normalizeDeviceId(deviceId);
    const validUntil = parseEndDate(endDate);
    if (!keyPair.current) return;
    if (!id) {
      setError("Identifiant invalide (format BZ-XXXX-XXXX).");
      return;
    }
    if (!validUntil || validUntil < Date.now()) {
      setError("Date de fin invalide ou passée (format JJ/MM/AAAA).");
      return;
    }
    const token = issueToken(keyPair.current, id, validUntil);
    setMessage(buildActivationMessage(token));
    setError("");
    setStep("result");
  };

  const handleCopy = async () => {
    if (await writeClipboard(message)) {
      Alert.alert("Copié", "Le jeton est dans le presse-papiers.");
    } else {
      setError("Copie impossible : sélectionnez le jeton ci-dessus et copiez-le à la main.");
    }
  };

  const handleShare = async () => {
    const result = await shareText(message);
    if (result === "copied") Alert.alert("Copié", "Partage indisponible : jeton copié.");
    if (result === "failed") setError("Partage impossible : sélectionnez le jeton et copiez-le à la main.");
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.container}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Mode admin</Text>

            {step === "phrase" && (
              <>
                <Text style={styles.subtitle}>Tapez votre phrase secrète.</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Phrase secrète"
                  placeholderTextColor="#545C7A"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={phrase}
                  onChangeText={(t) => {
                    setPhrase(t);
                    setError("");
                  }}
                  editable={!unlocking}
                />
                {unlocking && (
                  <View style={styles.row}>
                    <ActivityIndicator color="#F97316" />
                    <Text style={styles.hint}>Calcul en cours, patientez (jusqu&apos;à 1 minute)… {progress}%</Text>
                  </View>
                )}
              </>
            )}

            {step === "issue" && (
              <>
                <Text style={styles.label}>Identifiant du client</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, styles.flex]}
                    placeholder="BZ-XXXX-XXXX"
                    placeholderTextColor="#545C7A"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    value={deviceId}
                    onChangeText={(t) => {
                      setDeviceId(t);
                      setError("");
                    }}
                  />
                  <TouchableOpacity style={styles.smallButton} onPress={handlePaste}>
                    <Text style={styles.smallButtonText}>Coller</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.label}>Date de fin (JJ/MM/AAAA)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex : 30/12/2026"
                  placeholderTextColor="#545C7A"
                  keyboardType="numbers-and-punctuation"
                  value={endDate}
                  onChangeText={(t) => {
                    setEndDate(t);
                    setError("");
                  }}
                />
                <View style={styles.quickRow}>
                  {QUICK_DURATIONS.map((q) => (
                    <TouchableOpacity
                      key={q.label}
                      style={styles.quickButton}
                      onPress={() => setEndDate(dateInDays(q.days))}
                    >
                      <Text style={styles.quickText}>{q.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {step === "result" && (
              <>
                <Text style={styles.subtitle}>Jeton à envoyer au client (valable jusqu&apos;au {endDate}) :</Text>
                <Text selectable style={styles.message}>
                  {message}
                </Text>
              </>
            )}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.actions}>
              {step === "phrase" && (
                <TouchableOpacity
                  style={[styles.primary, unlocking && styles.disabled]}
                  onPress={handleUnlock}
                  disabled={unlocking}
                >
                  <Text style={styles.primaryText}>Déverrouiller</Text>
                </TouchableOpacity>
              )}
              {step === "issue" && (
                <TouchableOpacity style={styles.primary} onPress={handleGenerate}>
                  <Text style={styles.primaryText}>Générer le jeton</Text>
                </TouchableOpacity>
              )}
              {step === "result" && (
                <>
                  <TouchableOpacity style={styles.primary} onPress={handleShare}>
                    <Text style={styles.primaryText}>Partager</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondary} onPress={handleCopy}>
                    <Text style={styles.secondaryText}>Copier</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity style={styles.secondary} onPress={close}>
                <Text style={styles.secondaryText}>Fermer</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(5,8,18,0.92)",
    padding: 15,
  },
  container: {
    backgroundColor: "#141B33",
    borderRadius: 9,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    width: "100%",
    maxHeight: "90%",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#F4F6FF", marginBottom: 6 },
  subtitle: { color: "#B7BFD8", fontSize: 14, marginBottom: 9 },
  label: {
    fontWeight: "700",
    color: "#B7BFD8",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  input: {
    backgroundColor: "#1B2342",
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 11,
    height: 48,
    color: "#F4F6FF",
    fontSize: 15,
    marginBottom: 9,
  },
  flex: { flex: 1 },
  inputRow: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  smallButton: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 5,
    backgroundColor: "rgba(34,211,238,0.12)",
    borderWidth: 1,
    borderColor: "rgba(34,211,238,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  smallButtonText: { color: "#22D3EE", fontWeight: "700" },
  quickRow: { flexDirection: "row", gap: 6, marginBottom: 9 },
  quickButton: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 5,
    backgroundColor: "#1B2342",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  quickText: { color: "#B7BFD8", fontWeight: "700", fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 9 },
  hint: { color: "#7A83A2", fontSize: 13, flex: 1 },
  message: {
    color: "#F4F6FF",
    fontSize: 13,
    backgroundColor: "#1B2342",
    borderRadius: 5,
    padding: 11,
    lineHeight: 19,
  },
  error: { color: "#F43F5E", fontSize: 13, marginTop: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 12 },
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
  disabled: { opacity: 0.5 },
});
