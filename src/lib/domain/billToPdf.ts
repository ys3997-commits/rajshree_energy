import { unzipSync, strFromU8 } from "fflate";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import mammoth from "mammoth";
import sharp from "sharp";
import * as XLSX from "xlsx";

const MAX_TEXT_CHARS = 200_000;
const MAX_PDF_PAGES = 40;
const MAX_SHEET_ROWS = 800;
const MAX_SHEET_COLS = 16;
const MAX_ZIP_BYTES = 20 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set([
  "txt",
  "csv",
  "tsv",
  "md",
  "json",
  "html",
  "htm",
  "log",
  "xml",
  "rtf",
]);

const SHEET_EXTENSIONS = new Set(["xlsx", "xls", "xlsb", "ods", "csv", "tsv"]);

export function billPdfFileName(fileName: string): string {
  const base = fileName
    .replace(/[/\\]/g, " ")
    .replace(/[\r\n\0"]/g, "")
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/\s+/g, " ")
    .slice(0, 120)
    .trim();
  return `${base || "document"}.pdf`;
}

export async function convertBillUploadToPdf(input: {
  fileName: string;
  bytes: Uint8Array;
}): Promise<{ fileName: string; mime: "application/pdf"; bytes: Buffer }> {
  const fileName = billPdfFileName(input.fileName);
  const bytes = input.bytes;
  if (bytes.byteLength === 0) throw new Error("Document is required");

  const ext = fileExtension(input.fileName);
  let pdf: Buffer;
  if (isPdfBytes(bytes)) {
    pdf = Buffer.from(bytes);
  } else if (isImageBytes(bytes)) {
    pdf = await imageToPdf(bytes);
  } else if (SHEET_EXTENSIONS.has(ext) || isZipKind(bytes, "xlsx")) {
    pdf = await sheetsToPdf(bytes);
  } else if (ext === "docx" || isZipKind(bytes, "docx")) {
    pdf = await docxToPdf(bytes);
  } else if (ext === "pptx" || ext === "odp" || isZipKind(bytes, "pptx")) {
    pdf = await textToPdf(presentationText(bytes));
  } else if (ext === "odt" || isZipKind(bytes, "odt")) {
    pdf = await textToPdf(odtText(bytes));
  } else if (ext === "doc") {
    pdf = await textToPdf(binaryStrings(bytes));
  } else if (TEXT_EXTENSIONS.has(ext) || looksLikeText(bytes)) {
    pdf = await textToPdf(decodeText(bytes, ext));
  } else {
    throw new Error("This file could not be converted to PDF");
  }

  if (!isPdfBytes(pdf)) {
    throw new Error("This file could not be converted to PDF");
  }
  return { fileName, mime: "application/pdf", bytes: pdf };
}

function fileExtension(fileName: string): string {
  const base = fileName.trim().toLowerCase();
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1);
}

function isPdfBytes(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, Math.min(bytes.length, 1024))).toString(
    "latin1",
  );
  return head.includes("%PDF-");
}

function isImageBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return true;
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true;
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;
  if (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) {
    return true;
  }
  if (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a) {
    return true;
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  return (
    bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
  );
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 8000));
  if (sample.length === 0) return false;
  let printable = 0;
  for (const byte of sample) {
    if (byte === 0) return false;
    if (
      byte === 9 ||
      byte === 10 ||
      byte === 13 ||
      (byte >= 32 && byte <= 126) ||
      byte >= 128
    ) {
      printable += 1;
    }
  }
  return printable / sample.length > 0.9;
}

function pdfSafeText(value: string): string {
  return value
    .replace(/\u20b9/g, "Rs ")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[^\n\t\x20-\x7E\u00A0-\u00FF]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function textToPdf(raw: string): Promise<Buffer> {
  let text = pdfSafeText(raw);
  if (!text) throw new Error("This file has no content to convert to PDF");
  if (text.length > MAX_TEXT_CHARS) {
    text = `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Truncated]`;
  }
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = doc.internal.pageSize.getWidth() - margin * 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const lines = doc.splitTextToSize(text, maxW) as string[];
  let y = margin;
  let pages = 1;
  for (const line of lines) {
    if (y > pageH - margin) {
      if (pages >= MAX_PDF_PAGES) break;
      doc.addPage();
      pages += 1;
      y = margin;
    }
    doc.text(line, margin, y);
    y += 14;
  }
  return Buffer.from(doc.output("arraybuffer"));
}

async function imageToPdf(bytes: Uint8Array): Promise<Buffer> {
  let png: Buffer;
  let width = 0;
  let height = 0;
  try {
    const image = sharp(Buffer.from(bytes), { failOn: "none", animated: false }).rotate();
    png = await image.png().toBuffer();
    const meta = await sharp(png).metadata();
    width = meta.width ?? 0;
    height = meta.height ?? 0;
  } catch {
    throw new Error("This image could not be converted to PDF");
  }
  if (!width || !height) {
    throw new Error("This image could not be converted to PDF");
  }

  const landscape = width > height;
  const doc = new jsPDF({
    orientation: landscape ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 28;
  const scale = Math.min((pageW - margin * 2) / width, (pageH - margin * 2) / height);
  const drawW = width * scale;
  const drawH = height * scale;
  doc.addImage(
    `data:image/png;base64,${png.toString("base64")}`,
    "PNG",
    (pageW - drawW) / 2,
    (pageH - drawH) / 2,
    drawW,
    drawH,
  );
  return Buffer.from(doc.output("arraybuffer"));
}

async function sheetsToPdf(bytes: Uint8Array): Promise<Buffer> {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(Buffer.from(bytes), {
      type: "buffer",
      cellFormula: false,
      cellHTML: false,
      cellDates: true,
    });
  } catch {
    throw new Error("This file could not be converted to PDF");
  }
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  let wrote = false;
  workbook.SheetNames.forEach((name, index) => {
    const sheet = workbook.Sheets[name];
    if (!sheet) return;
    const grid = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    });
    const rows = grid
      .map((row) =>
        (Array.isArray(row) ? row : [])
          .slice(0, MAX_SHEET_COLS)
          .map((cell) => pdfSafeText(String(cell ?? ""))),
      )
      .filter((row) => row.some((cell) => cell !== ""))
      .slice(0, MAX_SHEET_ROWS);
    if (rows.length === 0) return;
    if (wrote) doc.addPage();
    wrote = true;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(pdfSafeText(name) || `Sheet ${index + 1}`, 28, 28);
    autoTable(doc, {
      head: [rows[0]],
      body: rows.slice(1),
      startY: 40,
      margin: 28,
      styles: { font: "helvetica", fontSize: 8, overflow: "linebreak" },
      headStyles: { fillColor: [31, 92, 85], textColor: 255 },
    });
  });
  if (!wrote) throw new Error("This file has no content to convert to PDF");
  return Buffer.from(doc.output("arraybuffer"));
}

async function docxToPdf(bytes: Uint8Array): Promise<Buffer> {
  try {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return await textToPdf(result.value);
  } catch (error) {
    if (error instanceof Error && /no content to convert/i.test(error.message)) {
      throw error;
    }
    throw new Error("This file could not be converted to PDF");
  }
}

function readZip(bytes: Uint8Array): Record<string, Uint8Array> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("This file could not be converted to PDF");
  }
  let total = 0;
  for (const data of Object.values(files)) {
    total += data.length;
    if (total > MAX_ZIP_BYTES) {
      throw new Error("This file is too large to convert to PDF");
    }
  }
  return files;
}

function isZipKind(
  bytes: Uint8Array,
  kind: "docx" | "xlsx" | "pptx" | "odt",
): boolean {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  try {
    const names = Object.keys(readZip(bytes)).map((name) => name.replace(/\\/g, "/").toLowerCase());
    if (kind === "docx") return names.some((name) => name.endsWith("word/document.xml"));
    if (kind === "xlsx") return names.some((name) => name.endsWith("xl/workbook.xml"));
    if (kind === "pptx") {
      return names.some((name) => /ppt\/slides\/slide\d+\.xml$/.test(name));
    }
    return names.includes("content.xml");
  } catch {
    return false;
  }
}

function presentationText(bytes: Uint8Array): string {
  const files = readZip(bytes);
  const slides = Object.keys(files)
    .filter((name) => /ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => slideNumber(a) - slideNumber(b));
  if (slides.length > 0) {
    return slides
      .map((name, index) => `Slide ${index + 1}\n${xmlText(strFromU8(files[name]))}`)
      .join("\n\n");
  }
  const content = files["content.xml"];
  if (content) return xmlText(strFromU8(content));
  throw new Error("This file has no content to convert to PDF");
}

function odtText(bytes: Uint8Array): string {
  const content = readZip(bytes)["content.xml"];
  if (!content) throw new Error("This file has no content to convert to PDF");
  return xmlText(strFromU8(content));
}

function slideNumber(name: string): number {
  const match = /slide(\d+)\.xml$/i.exec(name);
  return match ? Number(match[1]) : 0;
}

function xmlText(xml: string): string {
  return decodeXml(
    xml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " "),
  );
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function decodeText(bytes: Uint8Array, ext: string): string {
  const raw = Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "");
  if (ext === "rtf") return rtfToText(raw);
  if (ext === "html" || ext === "htm") return xmlText(raw);
  return raw;
}

function rtfToText(raw: string): string {
  return raw
    .replace(/\\par[d]?/g, "\n")
    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
    .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
    .replace(/[{}]/g, " ");
}

function binaryStrings(bytes: Uint8Array): string {
  const text = Buffer.from(bytes).toString("latin1");
  return (text.match(/[\x20-\x7E]{4,}/g) ?? []).join("\n");
}
