import { describe, expect, it } from "vitest";
import { parseUploadIntent, StaffDocumentError } from "../../src/clinic/staff/staffDocuments.service";

const pdfIntent = {
  documentType: "license",
  displayFilename: "professional-license.pdf",
  mimeType: "application/pdf",
  byteSize: 1_024,
  checksum: "a".repeat(64),
  expiresOn: "2027-09-26",
};

describe("staff document input", () => {
  it("accepts bounded PDF and image upload intents", () => {
    expect(parseUploadIntent(pdfIntent)).toEqual(pdfIntent);
    expect(parseUploadIntent({ ...pdfIntent, displayFilename: "license.png", mimeType: "image/png" })).toMatchObject({ mimeType: "image/png" });
    expect(parseUploadIntent({ ...pdfIntent, displayFilename: "license.jpg", mimeType: "image/jpeg" })).toMatchObject({ mimeType: "image/jpeg" });
    expect(parseUploadIntent({ ...pdfIntent, displayFilename: "license.webp", mimeType: "image/webp" })).toMatchObject({ mimeType: "image/webp" });
  });

  it("rejects unsupported, oversized, or malformed document requests", () => {
    expect(() => parseUploadIntent({ ...pdfIntent, mimeType: "image/gif" })).toThrow(StaffDocumentError);
    expect(() => parseUploadIntent({ ...pdfIntent, byteSize: 25 * 1024 * 1024 + 1 })).toThrow(StaffDocumentError);
    expect(() => parseUploadIntent({ ...pdfIntent, checksum: "abc" })).toThrow(StaffDocumentError);
    expect(() => parseUploadIntent({ ...pdfIntent, expiresOn: "2027-02-30" })).toThrow(StaffDocumentError);
  });
});
