import type { RunAgentPromptImage } from "@/types";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOC_APPEND_CHARS = 28_000;
const MAX_PDF_PAGES = 40;

let pdfWorkerConfigured = false;

function ensurePdfWorker(): void {
  if (pdfWorkerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
  pdfWorkerConfigured = true;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let j = 0; j < bytes.length; j += chunk) {
    binary += String.fromCharCode(...bytes.subarray(j, j + chunk));
  }
  return btoa(binary);
}

async function fileToPromptImage(file: File): Promise<RunAgentPromptImage> {
  const buf = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buf);
  const blob = new Blob([buf], { type: file.type || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
      img.src = url;
    });
    const width = Math.max(1, img.naturalWidth || 1);
    const height = Math.max(1, img.naturalHeight || 1);
    return { data: base64, dimension: { width, height } };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function extractPdfText(file: File): Promise<string> {
  ensurePdfWorker();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const parts: string[] = [];
  const n = Math.min(pdf.numPages, MAX_PDF_PAGES);
  for (let p = 1; p <= n; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ("str" in item && typeof item.str === "string" ? item.str : ""))
      .join(" ");
    if (line.trim()) {
      parts.push(`--- Página ${p} ---\n${line.trim()}`);
    }
  }
  if (pdf.numPages > MAX_PDF_PAGES) {
    parts.push(`[… PDF truncado: solo las primeras ${MAX_PDF_PAGES} páginas ---]`);
  }
  return parts.join("\n\n");
}

export type PreparedRequirementAttachments = {
  images: RunAgentPromptImage[];
  documentAppendix: string;
  errors: string[];
};

/**
 * Convierte archivos del requerimiento en imágenes para la API de Cursor (máx. 5 raster)
 * y texto anexo para PDF / .txt / .md.
 */
export async function prepareRequirementAttachments(files: File[]): Promise<PreparedRequirementAttachments> {
  const errors: string[] = [];
  const images: RunAgentPromptImage[] = [];
  const textParts: string[] = [];

  for (const file of files) {
    const name = file.name || "sin-nombre";
    const lower = name.toLowerCase();

    if (file.type === "image/svg+xml" || lower.endsWith(".svg")) {
      errors.push(`«${name}»: SVG no es compatible con la API de agentes (usa PNG o JPEG).`);
      continue;
    }

    if (file.type.startsWith("image/")) {
      if (images.length >= MAX_IMAGES) {
        errors.push(`«${name}»: omitida (solo las primeras ${MAX_IMAGES} imágenes se envían a Cursor).`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`«${name}»: imagen demasiado grande (máx. ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB).`);
        continue;
      }
      try {
        images.push(await fileToPromptImage(file));
      } catch {
        errors.push(`«${name}»: no se pudo leer como imagen.`);
      }
      continue;
    }

    if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
      try {
        const txt = await extractPdfText(file);
        if (!txt.trim()) {
          errors.push(`«${name}»: el PDF no devolvió texto seleccionable (prueba otro PDF o adjunta capturas).`);
        } else {
          textParts.push(`### Documento: ${name}\n\n${txt.trim()}`);
        }
      } catch {
        errors.push(`«${name}»: no se pudo extraer texto del PDF.`);
      }
      continue;
    }

    if (
      file.type === "text/plain" ||
      file.type === "text/markdown" ||
      lower.endsWith(".txt") ||
      lower.endsWith(".md")
    ) {
      try {
        const txt = await file.text();
        textParts.push(`### Documento: ${name}\n\n${txt.trim()}`);
      } catch {
        errors.push(`«${name}»: no se pudo leer el archivo de texto.`);
      }
      continue;
    }

    errors.push(
      `«${name}»: tipo no soportado (${file.type || "desconocido"}). Usa imágenes (PNG, JPEG, WebP, GIF), PDF o .txt/.md.`
    );
  }

  let documentAppendix = textParts.join("\n\n");
  if (documentAppendix.length > MAX_DOC_APPEND_CHARS) {
    documentAppendix =
      documentAppendix.slice(0, MAX_DOC_APPEND_CHARS) +
      "\n\n[… texto de documentos truncado por tamaño máximo]";
  }

  return { images, documentAppendix, errors };
}
