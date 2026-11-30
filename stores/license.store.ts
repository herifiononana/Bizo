import { LicenseEvaluation } from "@/interface/license/license";
import { create } from "zustand";

interface LicenseState {
  loaded: boolean;
  deviceId: string;
  evaluation: LicenseEvaluation | null;
  set: (patch: Partial<Omit<LicenseState, "set">>) => void;
}

export const useLicenseStore = create<LicenseState>((set) => ({
  loaded: false,
  deviceId: "",
  evaluation: null,
  set: (patch) => set(patch),
}));
