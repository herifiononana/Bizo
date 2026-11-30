import { Share } from "react-native";

// Chargé à la demande : si le module natif manque (Expo Go), l'app ne plante pas au démarrage.
const loadClipboard = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("expo-clipboard") as typeof import("expo-clipboard");

/** Lit le presse-papiers ; renvoie null si l'accès est refusé ou indisponible. */
export async function readClipboard(): Promise<string | null> {
  try {
    return await loadClipboard().getStringAsync();
  } catch {
    return null;
  }
}

/** Copie un texte ; renvoie false si l'accès est refusé ou indisponible. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await loadClipboard().setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Partage un texte via la feuille de partage native.
 * Sur le web (Share absent), retombe sur la copie dans le presse-papiers.
 * Renvoie "shared", "copied" ou "failed".
 */
export async function shareText(message: string): Promise<"shared" | "copied" | "failed"> {
  try {
    await Share.share({ message });
    return "shared";
  } catch {
    return (await writeClipboard(message)) ? "copied" : "failed";
  }
}
