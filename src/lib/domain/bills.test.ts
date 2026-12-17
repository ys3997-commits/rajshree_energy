import { describe, expect, it } from "vitest";
import {
  billDateRange,
  canApproveBill,
  canRejectBill,
  canUploadBill,
  canViewBill,
  billFileContentDisposition,
  defaultBillSortDir,
  parseBillSort,
  parseBillStatusFilter,
  parseBillTextFilter,
  parseIssuedByKeywords,
  parseIsoDay,
  validateBillFile,
  validateBillFiles,
  validateBillRemark,
  validateOwnerReviewRemark,
  countRemarkWords,
  remarkFirstLine,
  remarkIsExpandable,
  MAX_BILL_REMARK_WORDS,
  validateApproverName,
  validateAccountVoucherNo,
  validateInvoiceAmount,
  validateInvoiceIssuedBy,
  validateBillUpload,
  isBillAccountVoucherComplete,
} from "./bills";

describe("parseBillStatusFilter", () => {
  it("treats empty and all as no filter", () => {
    expect(parseBillStatusFilter(undefined)).toBeNull();
    expect(parseBillStatusFilter("all")).toBeNull();
  });

  it("accepts pending, approved, and rejected", () => {
    expect(parseBillStatusFilter("pending")).toBe("PENDING");
    expect(parseBillStatusFilter("Approved")).toBe("APPROVED");
    expect(parseBillStatusFilter("REJECTED")).toBe("REJECTED");
  });

  it("ignores unknown values", () => {
    expect(parseBillStatusFilter("completed")).toBeNull();
  });
});

describe("bill list filters", () => {
  it("parses ISO days and ignores junk", () => {
    expect(parseIsoDay("2026-08-20")).toBe("2026-08-20");
    expect(parseIsoDay(" 2026-08-20 ")).toBe("2026-08-20");
    expect(parseIsoDay("20/08/2026")).toBeNull();
    expect(parseIsoDay("")).toBeNull();
  });

  it("trims optional text filters", () => {
    expect(parseBillTextFilter(" Raj ")).toBe("Raj");
    expect(parseBillTextFilter("  ")).toBeNull();
  });

  it("accepts approval list sort columns", () => {
    expect(parseBillSort("date", "asc")).toEqual({ sort: "date", dir: "asc" });
    expect(parseBillSort("amount", "desc")).toEqual({
      sort: "amount",
      dir: "desc",
    });
    expect(parseBillSort("sentBy", undefined)).toEqual({
      sort: "sentBy",
      dir: "asc",
    });
    expect(parseBillSort("issuedBy", "nope")).toEqual({
      sort: "issuedBy",
      dir: "asc",
    });
    expect(parseBillSort("status", "asc")).toBeNull();
    expect(parseBillSort("", "asc")).toBeNull();
    expect(defaultBillSortDir("date")).toBe("desc");
    expect(defaultBillSortDir("approver")).toBe("asc");
  });

  it("builds a download header for any file name", () => {
    expect(billFileContentDisposition("invoice.pdf", true)).toBe(
      "attachment; filename=\"invoice.pdf\"; filename*=UTF-8''invoice.pdf",
    );
    expect(billFileContentDisposition("note.docx", false)).toContain("inline;");
    expect(billFileContentDisposition('bad"\nname.xlsx', true)).not.toMatch(
      /[\r\n]/,
    );
  });

  it("splits invoice issued-by keywords and drops duplicates", () => {
    expect(parseIssuedByKeywords("  Tata   Steel ")).toEqual(["Tata", "Steel"]);
    expect(parseIssuedByKeywords("tata Tata")).toEqual(["tata"]);
    expect(parseIssuedByKeywords("   ")).toEqual([]);
    expect(parseIssuedByKeywords(undefined)).toEqual([]);
  });

  it("builds an inclusive date range", () => {
    expect(billDateRange(null, null)).toEqual({});
    expect(billDateRange("2026-08-01", "2026-08-20")).toEqual({
      date: {
        gte: new Date("2026-08-01T00:00:00.000Z"),
        lte: new Date("2026-08-20T23:59:59.999Z"),
      },
    });
  });
});

describe("bill remarks and files", () => {
  it("requires a non-empty remark", () => {
    expect(() => validateBillRemark("  ", "Remark")).toThrow("Remark is required");
    expect(validateBillRemark(" Need payment ", "Remark")).toBe("Need payment");
  });

  it("limits remarks to twenty-five words", () => {
    expect(countRemarkWords("one two three")).toBe(3);
    expect(
      validateOwnerReviewRemark("approved for payment today", "Approval remark"),
    ).toBe("approved for payment today");
    expect(() =>
      validateOwnerReviewRemark(
        Array.from({ length: 26 }, (_, i) => `word${i + 1}`).join(" "),
        "Approval remark",
      ),
    ).toThrow(/at most 25 words/i);
    expect(
      validateOwnerReviewRemark("need payment approval", "Doer remark"),
    ).toBe("need payment approval");
    expect(
      validateOwnerReviewRemark("  ", "Approval remark", { optional: true }),
    ).toBe("");
    expect(() =>
      validateOwnerReviewRemark("  ", "Rejection remark"),
    ).toThrow("Rejection remark is required");
    expect(MAX_BILL_REMARK_WORDS).toBe(25);
  });

  it("requires invoice issuer and a positive amount", () => {
    expect(() => validateInvoiceIssuedBy("  ")).toThrow("Invoice issued by is required");
    expect(validateInvoiceIssuedBy(" acme logistics ")).toBe("acme logistics");
    expect(() => validateInvoiceAmount("")).toThrow("Invoice amount is required");
    expect(() => validateInvoiceAmount("0")).toThrow(/greater than zero/);
    expect(validateInvoiceAmount("1,250.50")).toBe("1250.50");
    expect(() => validateApproverName("  ")).toThrow("Approver name is required");
    expect(validateApproverName(" raj ")).toBe("raj");
  });

  it("accepts a small PDF and rejects oversize or unknown types", () => {
    expect(
      validateBillFile({ name: "taxi.pdf", type: "application/pdf", size: 1200 }),
    ).toEqual({ fileName: "taxi.pdf", mime: "application/pdf" });

    expect(() =>
      validateBillFile({ name: "note.txt", type: "text/plain", size: 12 }),
    ).toThrow(/PDF or image/);

    expect(() =>
      validateBillFile({
        name: "scan.jpg",
        type: "image/jpeg",
        size: 5 * 1024 * 1024,
      }),
    ).toThrow(/4 MB/);
  });

  it("accepts any approval upload within the size limit", () => {
    expect(validateBillUpload({ name: "invoice.docx", size: 20 })).toEqual({
      fileName: "invoice.docx",
    });
    expect(() => validateBillUpload({ name: " ", size: 0 })).toThrow(
      /required/i,
    );
    expect(() =>
      validateBillUpload({ name: "big.pdf", size: 5 * 1024 * 1024 }),
    ).toThrow(/4 MB/);
  });

  it("accepts one file and rejects more than one", () => {
    expect(
      validateBillFiles([
        { name: "a.pdf", type: "application/pdf", size: 100 },
      ]),
    ).toHaveLength(1);

    expect(() =>
      validateBillFiles([
        { name: "a.pdf", type: "application/pdf", size: 100 },
        { name: "b.jpg", type: "image/jpeg", size: 200 },
      ]),
    ).toThrow(/only one document/i);
  });
});

describe("bill account voucher", () => {
  it("marks voucher complete when non-empty", () => {
    expect(isBillAccountVoucherComplete({ accountVoucherNo: " PV-1 " })).toBe(
      true,
    );
    expect(isBillAccountVoucherComplete({ accountVoucherNo: "  " })).toBe(false);
  });
});

describe("bill access", () => {
  it("lets staff upload and see all company bills", () => {
    const staff = { kind: "staff", id: "s1" };
    expect(canUploadBill(staff)).toBe(true);
    expect(canViewBill(staff)).toBe(true);
    expect(canViewBill({ kind: "none" })).toBe(false);
    expect(canApproveBill(staff, "PENDING")).toBe(false);
    expect(canRejectBill(staff, "PENDING")).toBe(false);
  });

  it("lets the owner approve pending or recently rejected bills and reject only pending", () => {
    const owner = { kind: "owner" };
    const now = new Date("2026-03-20T10:00:00.000Z");
    const rejectedRecently = new Date("2026-03-10T08:00:00.000Z"); // 10 IST days earlier
    const rejectedTooOld = new Date("2026-03-04T08:00:00.000Z"); // 16 IST days earlier
    expect(canUploadBill(owner)).toBe(false);
    expect(canViewBill(owner)).toBe(true);
    expect(canApproveBill(owner, "PENDING")).toBe(true);
    expect(canRejectBill(owner, "PENDING")).toBe(true);
    expect(
      canApproveBill(owner, "REJECTED", { reviewedAt: rejectedRecently, now }),
    ).toBe(true);
    expect(
      canApproveBill(owner, "REJECTED", {
        reviewedAt: rejectedRecently,
        now: new Date("2026-03-25T10:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      canApproveBill(owner, "REJECTED", { reviewedAt: rejectedTooOld, now }),
    ).toBe(false);
    expect(canApproveBill(owner, "REJECTED", { reviewedAt: null, now })).toBe(
      false,
    );
    expect(canRejectBill(owner, "REJECTED")).toBe(false);
    expect(canApproveBill(owner, "APPROVED")).toBe(false);
    expect(canRejectBill(owner, "APPROVED")).toBe(false);
  });
});

describe("remark preview", () => {
  it("shows the first line only", () => {
    expect(remarkFirstLine("  line one\nline two ")).toBe("line one");
    expect(remarkFirstLine("single")).toBe("single");
    expect(remarkFirstLine("  ")).toBe("");
  });

  it("marks multi-line and long single-line remarks as expandable", () => {
    expect(remarkIsExpandable("one\ntwo")).toBe(true);
    expect(remarkIsExpandable("short")).toBe(false);
    expect(remarkIsExpandable("a".repeat(49))).toBe(true);
  });
});

describe("account voucher no", () => {
  it("trims voucher numbers", () => {
    expect(validateAccountVoucherNo("  PV-102 ")).toBe("PV-102");
    expect(validateAccountVoucherNo("")).toBe("");
  });
});
