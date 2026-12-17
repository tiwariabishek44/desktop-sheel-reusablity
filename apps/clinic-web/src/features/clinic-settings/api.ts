import type { ClinicProfile, ClinicProfileUpdate, ClinicUserAccount, ClinicUserCreate, ClinicUserPasswordChange, ClinicUserUpdate } from "@/features/clinic-settings/types";
import { clinicRequest } from "@/shared/api/httpClient";

export const clinicSettingsApi = {
  clinicProfile: async (idToken: string): Promise<ClinicProfile> => (await clinicRequest<{ profile: ClinicProfile }>("/v1/clinic/profile", idToken)).profile,
  updateClinicProfile: async (idToken: string, input: ClinicProfileUpdate): Promise<ClinicProfile> => (await clinicRequest<{ profile: ClinicProfile }>("/v1/clinic/profile", idToken, { method: "PATCH", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input) })).profile,
  clinicUsers: async (idToken: string): Promise<ClinicUserAccount[]> => (await clinicRequest<{ users: ClinicUserAccount[] }>("/v1/clinic/users", idToken)).users,
  createClinicUser: async (idToken: string, input: ClinicUserCreate): Promise<ClinicUserAccount> => (await clinicRequest<{ user: ClinicUserAccount }>("/v1/clinic/users", idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input) })).user,
  updateClinicUser: async (idToken: string, clinicUserId: string, input: ClinicUserUpdate): Promise<ClinicUserAccount> => (await clinicRequest<{ user: ClinicUserAccount }>(`/v1/clinic/users/${clinicUserId}`, idToken, { method: "PATCH", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input) })).user,
  changeClinicUserPassword: async (idToken: string, clinicUserId: string, input: ClinicUserPasswordChange): Promise<void> => { await clinicRequest(`/v1/clinic/users/${clinicUserId}/password`, idToken, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify(input) }); }
};
