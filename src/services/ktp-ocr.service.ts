import { extractKtpFromRawText, inferMimeType } from "@/services/ktp-parser";
import { httpsCallable } from "firebase/functions";
import { functions } from "@/services/firebase";
import { isKtpScanEnabled } from "@/services/ktp-ocr-config";
import type { Gender } from "@/types";

export interface KtpScanResult {
  nik: string;
  fullName: string;
  dob: string;
  gender: Gender | null;
  address: string;
  raw?: Record<string, string>;
}

type OcrSpaceResponse = {
  IsErroredOnProcessing?: boolean | string;
  OCRExitCode?: number;
  ErrorMessage?: string | string[];
  ErrorDetails?: string | string[];
  ParsedResults?: {
    ParsedText?: string;
    ErrorMessage?: string;
    ErrorDetails?: string;
  }[];
};

const scanKtpCall = httpsCallable<{ image: string }, OcrSpaceResponse>(
  functions,
  "scanKtp",
  { timeout: 40000 },
);

function callableErrorMessage(error: unknown): string {
  const code = ((error as { code?: string })?.code ?? "").split("/").pop();

  switch (code) {
    case "unauthenticated":
      return "Sesi login berakhir. Silakan login kembali.";
    case "resource-exhausted":
      return "Batas scan KTP hari ini tercapai. Isi data secara manual.";
    case "invalid-argument":
      return "Foto KTP tidak valid.";
    case "deadline-exceeded":
      return "Scan KTP terlalu lama. Coba lagi.";
    case "not-found":
    case "unavailable":
      return "Server OCR belum aktif atau tidak terjangkau. Isi data secara manual.";
    default:
      return "Scan KTP gagal. Coba lagi.";
  }
}

async function imageToDataUrl(
  imageUri: string,
  mimeType?: string | null,
): Promise<string> {
  const imageResponse = await fetch(imageUri);

  if (!imageResponse.ok) {
    throw new Error("Foto KTP tidak dapat dibaca dari perangkat.");
  }

  const blob = await imageResponse.blob();
  const resolvedMimeType = inferMimeType(imageUri, mimeType, blob.type);

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Gagal membaca isi foto KTP."));
        return;
      }

      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(new Error("Gagal mengubah foto KTP menjadi Base64."));
    };

    reader.readAsDataURL(blob);
  });

  const base64Part = dataUrl.split(",")[1];

  if (!base64Part) {
    throw new Error("Format Base64 foto KTP tidak valid.");
  }

  // OCR.space mengharapkan data URI lengkap untuk parameter base64Image.
  return `data:${resolvedMimeType};base64,${base64Part}`;
}

export async function scanKtpFromImage(
  imageUri: string,
  imageMimeType?: string | null,
): Promise<KtpScanResult> {
  if (!isKtpScanEnabled()) {
    throw new Error("Scan KTP sedang dimatikan. Isi data secara manual.");
  }

  let base64Image: string;

  try {
    base64Image = await imageToDataUrl(imageUri, imageMimeType);
  } catch {
    throw new Error("Pilih foto KTP JPG, PNG, atau WebP yang dapat dibaca, atau isi data manual.");
  }

  // OCR dijalankan di SERVER (Cloud Function scanKtp). API key OCR tidak ada di aplikasi.
  let data: OcrSpaceResponse;

  try {
    data = (await scanKtpCall({ image: base64Image })).data;
  } catch (error) {
    throw new Error(callableErrorMessage(error));
  }

  const parsedText = data?.ParsedResults?.[0]?.ParsedText;
  if (data?.IsErroredOnProcessing === true || data?.IsErroredOnProcessing === "true" ||
      typeof parsedText !== "string" || !parsedText.trim()) {
    throw new Error("Teks KTP tidak terbaca. Coba foto yang lebih jelas atau isi data manual.");
  }

  const result = extractKtpFromRawText(parsedText);

  if (!result.nik && !result.fullName && !result.dob && !result.address) {
    throw new Error(
      "Foto berhasil dibaca, tetapi data KTP belum berhasil dikenali. Coba foto yang lebih jelas atau isi data secara manual.",
    );
  }

  return result;
}
