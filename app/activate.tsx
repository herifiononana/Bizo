import { ACTIVATION_MESSAGES } from "@/components/license-gate";
import { activateWithToken } from "@/services/license/manager";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { Alert } from "react-native";

// Cible du lien `bizo://activate?token=…` envoyé au client : active puis revient à l'accueil.
export default function ActivateScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await activateWithToken(token ?? "");
      if (cancelled) return;
      if (result === "ok") {
        Alert.alert("✅ Activation réussie", "Bizo est maintenant activé.");
      } else {
        Alert.alert("Activation impossible", ACTIVATION_MESSAGES[result]);
      }
      router.replace("/");
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  return null;
}
