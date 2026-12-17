import { describe, expect, it } from "vitest";
import { billPdfFileName, convertBillUploadToPdf } from "./billToPdf";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("convertBillUploadToPdf", () => {
  it("names the stored file as a pdf", () => {
    expect(billPdfFileName("Invoice Scan.JPG")).toBe("Invoice Scan.pdf");
    expect(billPdfFileName("notes")).toBe("notes.pdf");
  });

  it("keeps a pdf upload as a pdf", async () => {
    const source = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    const pdf = await convertBillUploadToPdf({
      fileName: "bill.pdf",
      bytes: source,
    });
    expect(pdf.mime).toBe("application/pdf");
    expect(pdf.fileName).toBe("bill.pdf");
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.bytes.equals(source)).toBe(true);
  });

  it("turns a text file into a pdf", async () => {
    const pdf = await convertBillUploadToPdf({
      fileName: "note.txt",
      bytes: Buffer.from("Transport bill for March"),
    });
    expect(pdf.fileName).toBe("note.pdf");
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("turns an image into a pdf", async () => {
    const pdf = await convertBillUploadToPdf({
      fileName: "scan.png",
      bytes: PNG,
    });
    expect(pdf.fileName).toBe("scan.pdf");
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.bytes.equals(PNG)).toBe(false);
  });

  it("turns a spreadsheet into a pdf", async () => {
    const pdf = await convertBillUploadToPdf({
      fileName: "lines.csv",
      bytes: Buffer.from("Item,Amount\nFreight,1200\n"),
    });
    expect(pdf.fileName).toBe("lines.pdf");
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
