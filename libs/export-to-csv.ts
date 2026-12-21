import {
  ARCHIVED_PRODUCTS_KEY,
  HISTORY_DELETE_PASSWORD_KEY,
  PRODUCTS_KEY,
  REFERENCE_KEY,
  SALES_HISTORY,
  SALES_KEY,
} from "@/constants/key-storage";
import { getData, saveData } from "@/storage";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import Papa from "papaparse";

const storageKeys = [
  SALES_KEY,
  PRODUCTS_KEY,
  REFERENCE_KEY,
  SALES_HISTORY,
  HISTORY_DELETE_PASSWORD_KEY,
  ARCHIVED_PRODUCTS_KEY,
];

export const exportAllDataToCSV = async (fileName: string) => {
  try {
    let allData: any[] = [];

    for (const key of storageKeys) {
      const data = await getData(key);
      const typed = (data ?? []).map((item: any) => ({ _type: key, ...item }));
      allData = [...allData, ...typed];
    }

    // ---- 1) trouver toutes les clés possibles ----
    const allKeys = Array.from(
      new Set(allData.flatMap((obj) => Object.keys(obj))),
    );

    // ---- 2) uniformiser les objets ----
    const normalized = allData.map((obj) => {
      const row: any = {};
      allKeys.forEach((key) => {
        row[key] = obj[key] ?? "";
      });
      return row;
    });

    // ---- 3) CSV final homogène ----
    const csv = Papa.unparse(normalized);

    const fileUri = FileSystem.documentDirectory + `${fileName}.csv`;

    await FileSystem.writeAsStringAsync(fileUri, csv, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri);
    }

    return fileUri;
  } catch (err) {
    console.error("Erreur exportAllDataToCSV :", err);
    return null;
  }
};

/** IMPORTER UN CSV SELECTIONNÉ */
const readCsvFile = async (uri: string): Promise<string> => {
  const options = { encoding: FileSystem.EncodingType.UTF8 };
  try {
    return await FileSystem.readAsStringAsync(uri, options);
  } catch {
    // Certains fournisseurs (content://) refusent la lecture directe : on copie d'abord en cache.
    const target = `${FileSystem.cacheDirectory}import-${Date.now()}.csv`;
    await FileSystem.copyAsync({ from: uri, to: target });
    try {
      return await FileSystem.readAsStringAsync(target, options);
    } finally {
      await FileSystem.deleteAsync(target, { idempotent: true });
    }
  }
};

export const importAllDataFromCSV = async (uri: string) => {
  try {
    const csvString = await readCsvFile(uri);
    const { data: imported } = Papa.parse(csvString, { header: true });

    const regroup: Record<string, any[]> = {
      [SALES_KEY]: [],
      [PRODUCTS_KEY]: [],
      [REFERENCE_KEY]: [],
      [SALES_HISTORY]: [],
      [HISTORY_DELETE_PASSWORD_KEY]: [],
      [ARCHIVED_PRODUCTS_KEY]: [],
    };

    const hasBackupRows = imported.some((row: any) => row?._type in regroup);
    if (!hasBackupRows) return false;

    imported.forEach((row: any) => {
      if (!row._type) return;
      const { _type, ...rest } = row;
      regroup[_type]?.push(rest);
    });

    let response: any = regroup;
    for (const key of storageKeys) {
      // const existing = await getData(key);
      const merged = [
        // ...existing,
        // ...regroup[key].filter(
        //   (item: any) => !existing.some((e: any) => e.id === item.id)
        // ),
        ...regroup[key],
      ];
      await saveData(key, merged);
    }

    return { data: response, success: true };
  } catch (err) {
    console.error("Erreur importAllDataFromCSV :", err);
    return false;
  }
};
