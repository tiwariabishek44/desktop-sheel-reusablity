import type { StaffClinicalWorkRow, StaffDocument, StaffDocumentUploadIntentInput, StaffProfile, StaffReference, StaffUpdateInput, StaffWriteInput } from "@/features/staff/types";
import { clinicBlobObjectUrl, clinicRequest } from "@/shared/api/httpClient";

export const staffApi = {
  listStaff: async (idToken: string): Promise<StaffProfile[]> => {
    const result = await clinicRequest<{ staff: StaffProfile[] }>("/v1/clinic/staff", idToken);
    return result.staff;
  },
  listStaffReferences: async (idToken: string): Promise<StaffReference[]> => {
    const result = await clinicRequest<{ staff: StaffReference[] }>("/v1/clinic/staff-references", idToken);
    return result.staff;
  },
  listStaffClinicalWork: async (idToken: string, staffId: string, startDate?: string, endDate?: string): Promise<StaffClinicalWorkRow[]> => {
    const query = startDate && endDate ? `?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}` : "";
    const result = await clinicRequest<{ work: StaffClinicalWorkRow[] }>(`/v1/clinic/staff/${staffId}/clinical-work${query}`, idToken);
    return result.work;
  },
  createStaff: async (idToken: string, input: StaffWriteInput): Promise<StaffProfile> => {
    const result = await clinicRequest<{ staff: StaffProfile }>("/v1/clinic/staff", idToken, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.staff;
  },
  updateStaff: async (idToken: string, staffId: string, input: StaffUpdateInput): Promise<StaffProfile> => {
    const result = await clinicRequest<{ staff: StaffProfile }>(`/v1/clinic/staff/${staffId}`, idToken, {
      method: "PATCH",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify(input),
    });
    return result.staff;
  },
  listStaffDocuments: async (idToken: string, staffId: string): Promise<StaffDocument[]> => {
    const result = await clinicRequest<{ documents: StaffDocument[] }>(`/v1/clinic/staff/${staffId}/documents`, idToken);
    return result.documents;
  },
  createStaffDocumentUploadIntent: async (idToken: string, staffId: string, input: StaffDocumentUploadIntentInput) => {
    const result = await clinicRequest<{ uploadIntent: { document: StaffDocument; uploadUrl: string; uploadHeaders: Record<string, string> } }>(`/v1/clinic/staff/${staffId}/documents`, idToken, {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input),
    });
    return result.uploadIntent;
  },
  finaliseStaffDocument: async (idToken: string, staffId: string, documentId: string): Promise<StaffDocument> => {
    const result = await clinicRequest<{ document: StaffDocument }>(`/v1/clinic/staff/${staffId}/documents/${documentId}/finalise`, idToken, {
      method: "POST", headers: { "idempotency-key": crypto.randomUUID() },
    });
    return result.document;
  },
  staffDocumentDownload: async (idToken: string, staffId: string, documentId: string): Promise<string> => {
    return clinicBlobObjectUrl(
      `/v1/clinic/staff/${staffId}/documents/${documentId}/download`,
      idToken,
      "staff_document_unavailable",
      "The private document could not be opened.",
    );
  },
  withdrawStaffDocument: async (idToken: string, staffId: string, documentId: string, reason: string): Promise<void> => {
    await clinicRequest<unknown>(`/v1/clinic/staff/${staffId}/documents/${documentId}/withdraw`, idToken, {
      method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ reason }),
    });
  }
};
