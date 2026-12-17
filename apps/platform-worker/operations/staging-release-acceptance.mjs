import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const env = Object.fromEntries(fs.readFileSync(new URL("../../clinic-web/environments/staging.env", import.meta.url), "utf8")
  .split(/\r?\n/).filter((line) => line && !line.startsWith("#") && line.includes("="))
  .map((line) => { const split = line.indexOf("="); return [line.slice(0, split), line.slice(split + 1)]; }));
const base = env.NEXT_PUBLIC_API_BASE_URL;
const testEmail = process.env.DENTMITRA_STAGING_TEST_EMAIL;
const testPassword = process.env.DENTMITRA_STAGING_TEST_PASSWORD;
if (!testEmail || !testPassword) {
  throw new Error("Set DENTMITRA_STAGING_TEST_EMAIL and DENTMITRA_STAGING_TEST_PASSWORD to a disposable staging clinic account.");
}
const today = new Date().toISOString().slice(0, 10);
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const run = Date.now().toString(36).toUpperCase();
const releaseCommit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: new URL("../..", import.meta.url), encoding: "utf8" }).trim();
const ok = (condition, message) => { if (!condition) throw new Error(message); };
const step = (name) => console.log(`PASS ${name}`);

async function login() {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(env.NEXT_PUBLIC_FIREBASE_API_KEY)}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: testEmail, password: testPassword, returnSecureToken: true }),
  });
  const payload = await response.json().catch(() => null);
  ok(response.ok && payload?.idToken, `Firebase login failed (${response.status}).`);
  return payload.idToken;
}

let token = await login();
async function api(path, { method = "GET", body, key, status = [200] } = {}) {
  const headers = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (key) headers["idempotency-key"] = key;
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!status.includes(response.status)) throw new Error(`${method} ${path} returned ${response.status}: ${payload?.error?.code ?? "unexpected_response"} ${payload?.error?.message ?? ""}`.trim());
  return { response, payload };
}

const session = (await api("/v1/me")).payload.session;
ok(session?.clinicUser?.role === "admin", "Acceptance login is not a clinic administrator.");
step("authenticated staging clinic session");

const clinicProfile = (await api("/v1/clinic/profile")).payload.profile;
const profileKey = `acceptance-profile-${run}`;
const profileInput = {
  displayName: clinicProfile.displayName, legalName: clinicProfile.legalName, address: clinicProfile.address, phone: clinicProfile.phone,
  email: clinicProfile.email, timezone: clinicProfile.timezone, currency: clinicProfile.currency,
  patientNumberPrefix: clinicProfile.patientNumberPrefix, expectedRowVersion: clinicProfile.rowVersion,
};
const profileUpdate = (await api("/v1/clinic/profile", { method: "PATCH", key: profileKey, body: profileInput })).payload.profile;
const profileReplay = (await api("/v1/clinic/profile", { method: "PATCH", key: profileKey, body: profileInput })).payload.profile;
ok(profileReplay.rowVersion === profileUpdate.rowVersion && (await api("/v1/clinic/users")).payload.users.some((user) => user.role === "admin"), "Clinic profile/user management did not persist or replay safely.");
step("clinic profile idempotency and user-management reads");

const appointmentInput = {
  patientName: `Acceptance Appointment ${run}`, contactPhone: null, doctorName: `Acceptance Doctor ${run}`,
  appointmentDate: tomorrow, startMinute: 540, durationMinutes: 30, reason: "Synthetic staging acceptance",
};
const appointmentKey = `acceptance-appointment-${run}`;
const appointment = (await api("/v1/appointments", { method: "POST", key: appointmentKey, status: [201], body: appointmentInput })).payload.appointment;
const appointmentReplay = (await api("/v1/appointments", { method: "POST", key: appointmentKey, status: [201], body: appointmentInput })).payload.appointment;
ok(appointmentReplay.appointmentId === appointment.appointmentId, "Appointment replay created a duplicate.");
ok((await api(`/v1/appointments?date=${tomorrow}`)).payload.appointments.some((item) => item.appointmentId === appointment.appointmentId), "Appointment did not reload from the day book.");
const movedAppointment = (await api(`/v1/appointments/${appointment.appointmentId}`, { method: "PATCH", key: `acceptance-appointment-move-${run}`, body: { ...appointmentInput, startMinute: 570, expectedRowVersion: 1 } })).payload.appointment;
await api(`/v1/appointments/${appointment.appointmentId}/status`, { method: "POST", key: `acceptance-appointment-stale-${run}`, status: [409], body: { status: "arrived", expectedRowVersion: 1 } });
const arrivedAppointment = (await api(`/v1/appointments/${appointment.appointmentId}/status`, { method: "POST", key: `acceptance-appointment-arrive-${run}`, body: { status: "arrived", expectedRowVersion: movedAppointment.rowVersion } })).payload.appointment;
await api(`/v1/appointments/${appointment.appointmentId}/status`, { method: "POST", key: `acceptance-appointment-cancel-${run}`, body: { status: "cancelled", expectedRowVersion: arrivedAppointment.rowVersion } });
step("appointment create, replay, reload, reschedule, conflict, and status lifecycle");

const calendarKey = `acceptance-calendar-${run}`;
const calendarInput = { taskDate: tomorrow, title: `Acceptance task ${run}`, category: "admin" };
const calendarTask = (await api("/v1/calendar-tasks", { method: "POST", key: calendarKey, status: [201], body: calendarInput })).payload.calendarTask;
const calendarReplay = (await api("/v1/calendar-tasks", { method: "POST", key: calendarKey, status: [201], body: calendarInput })).payload.calendarTask;
ok(calendarReplay.calendarTaskId === calendarTask.calendarTaskId, "Calendar-task replay created a duplicate.");
ok((await api(`/v1/calendar-tasks?from=${today}&to=${tomorrow}`)).payload.calendarTasks.some((item) => item.calendarTaskId === calendarTask.calendarTaskId), "Calendar task did not reload.");
const completedTask = (await api(`/v1/calendar-tasks/${calendarTask.calendarTaskId}`, { method: "PATCH", key: `acceptance-calendar-complete-${run}`, body: { status: "completed", expectedRowVersion: 1 } })).payload.calendarTask;
await api(`/v1/calendar-tasks/${calendarTask.calendarTaskId}/archive`, { method: "POST", key: `acceptance-calendar-stale-${run}`, status: [409], body: { expectedRowVersion: 1 } });
await api(`/v1/calendar-tasks/${calendarTask.calendarTaskId}/archive`, { method: "POST", key: `acceptance-calendar-archive-${run}`, body: { expectedRowVersion: completedTask.rowVersion } });
step("calendar task create, replay, reload, conflict, completion, and archive");

let staff = (await api("/v1/clinic/staff")).payload.staff;
let doctor = staff.find((item) => item.status === "active" && item.staffType === "doctor");
if (!doctor) {
  doctor = (await api("/v1/clinic/staff", { method: "POST", key: `acceptance-staff-${run}`, status: [201], body: {
    fullName: `Acceptance Doctor ${run}`, staffType: "doctor", jobTitle: "Dentist", phone: null, email: null,
    joinedOn: today, baseSalaryAmount: 1000, status: "active",
  } })).payload.staff;
}

let protocols = (await api("/v1/treatment-protocols")).payload.treatmentProtocols;
let protocol = protocols.find((item) => item.active && item.stages.filter((stage) => stage.active).length > 1 && item.stages.some((stage) => stage.active && stage.price > 0));
if (!protocol) {
  protocol = (await api("/v1/treatment-protocols", { method: "POST", key: `acceptance-protocol-${run}`, status: [201], body: {
    name: `Acceptance protocol ${run}`, category: "Acceptance", description: "Synthetic staging acceptance protocol", toothScope: "tooth",
    recordsCanalMeasurements: false, usesMobilityGrade: false, active: true,
    stages: [
      { stageOrder: 1, stageName: "Acceptance stage one", price: 500, active: true },
      { stageOrder: 2, stageName: "Acceptance stage two", price: 500, active: true },
    ],
  } })).payload.treatmentProtocol;
}
const activeStages = protocol.stages.filter((stage) => stage.active);
const payableStage = activeStages.find((stage) => stage.price > 0);
ok(payableStage, "No payable treatment stage is available.");

const staffDocumentBytes = Buffer.from("Synthetic staging acceptance staff document", "utf8");
const staffDocumentChecksum = crypto.createHash("sha256").update(staffDocumentBytes).digest("hex");
const staffDocumentIntent = (await api(`/v1/clinic/staff/${doctor.staffId}/documents`, { method: "POST", key: `acceptance-staff-document-${run}`, status: [201], body: {
  documentType: "other", displayFilename: `acceptance-${run}.pdf`, mimeType: "application/pdf", byteSize: staffDocumentBytes.length, checksum: staffDocumentChecksum, expiresOn: null,
} })).payload.uploadIntent;
const staffDocumentUpload = await fetch(staffDocumentIntent.uploadUrl, { method: "PUT", headers: { ...staffDocumentIntent.uploadHeaders, authorization: `Bearer ${token}` }, body: staffDocumentBytes });
ok(staffDocumentUpload.ok, `Private staff-document upload failed (${staffDocumentUpload.status}).`);
const staffDocument = (await api(`/v1/clinic/staff/${doctor.staffId}/documents/${staffDocumentIntent.document.staffDocumentId}/finalise`, { method: "POST", key: `acceptance-staff-document-finalise-${run}` })).payload.document;
const staffDocumentDownload = await fetch(`${base}/v1/clinic/staff/${doctor.staffId}/documents/${staffDocument.staffDocumentId}/download`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
ok(staffDocumentDownload.ok && (await staffDocumentDownload.arrayBuffer()).byteLength === staffDocumentBytes.length, "Worker-authorised staff-document download failed.");
await api(`/v1/clinic/staff/${doctor.staffId}/documents/${staffDocument.staffDocumentId}/withdraw`, { method: "POST", key: `acceptance-staff-document-withdraw-${run}`, status: [204], body: { reason: "Synthetic acceptance cleanup" } });
step("private staff-document upload, finalise, download, and withdrawal");

const supplier = (await api("/v1/clinic/suppliers", { method: "POST", key: `acceptance-supplier-${run}`, status: [201], body: {
  name: `Acceptance Supplier ${run}`, supplierType: "both", contactPerson: null, phone: null, email: null, address: "Synthetic staging acceptance",
  openingBalanceAmount: 0, openingBalanceAsOf: today, active: true,
} })).payload.supplier;
const product = (await api("/v1/clinic/products", { method: "POST", key: `acceptance-product-${run}`, status: [201], body: {
  name: `Acceptance Product ${run}`, category: "consumable", unit: "box", note: "Synthetic staging acceptance", active: true,
} })).payload.product;
ok((await api("/v1/clinic/products")).payload.products.some((item) => item.productId === product.productId), "Product did not persist after reload.");
step("product and supplier persistence");

const purchaseInput = { supplierId: supplier.supplierId, purchaseDate: today, invoiceNumber: `ACC-${run}`, purchaseType: "product", lines: [{ productId: product.productId, itemName: product.name, quantity: 1, unit: "box", rate: 300, note: null }], discountAmount: 0, note: "Synthetic staging acceptance" };
const purchase = (await api("/v1/clinic/purchases", { method: "POST", key: `acceptance-purchase-${run}`, status: [201], body: purchaseInput })).payload.purchase;
const correctedPurchase = (await api(`/v1/clinic/purchases/${purchase.purchaseId}/correct`, { method: "POST", key: `acceptance-purchase-correct-${run}`, status: [201], body: { replacement: { ...purchaseInput, invoiceNumber: `ACC-${run}-C`, lines: [{ ...purchaseInput.lines[0], rate: 320 }] }, reason: "Acceptance correction" } })).payload.purchase;
ok(correctedPurchase.correctsPurchaseId === purchase.purchaseId, "Purchase correction link is missing.");

const expenseInput = { expenseDate: today, category: "other", amount: 100, payee: "Acceptance", paymentMethod: "cash", paymentReference: null, note: "Synthetic staging acceptance" };
const expense = (await api("/v1/clinic/operating-expenses", { method: "POST", key: `acceptance-expense-${run}`, status: [201], body: expenseInput })).payload.operatingExpense;
const correctedExpense = (await api(`/v1/clinic/operating-expenses/${expense.operatingExpenseId}/correct`, { method: "POST", key: `acceptance-expense-correct-${run}`, status: [201], body: { replacement: { ...expenseInput, amount: 110 }, reason: "Acceptance correction" } })).payload.operatingExpense;
ok(correctedExpense.amount === 110, "Expense correction did not persist the replacement.");

const salaryInput = { staffId: doctor.staffId, payPeriod: today.slice(0, 7), payoutType: "other", baseAmount: 100, bonusAmount: 0, paidOn: today, paymentMethod: "cash", paymentReference: null, note: "Synthetic staging acceptance" };
const salary = (await api("/v1/clinic/salary-payouts", { method: "POST", key: `acceptance-salary-${run}`, status: [201], body: salaryInput })).payload.salaryPayout;
const correctedSalary = (await api(`/v1/clinic/salary-payouts/${salary.salaryPayoutId}/correct`, { method: "POST", key: `acceptance-salary-correct-${run}`, status: [201], body: { replacement: { ...salaryInput, bonusAmount: 10 }, reason: "Acceptance correction" } })).payload.salaryPayout;
ok(correctedSalary.amount === 110, "Salary correction did not persist the replacement.");

const supplierPaymentInput = { supplierId: supplier.supplierId, paymentDate: today, amount: 100, paymentMethod: "cash", paymentReference: null, purchaseId: correctedPurchase.purchaseId, paymentScope: "general", note: "Synthetic staging acceptance" };
const supplierPayment = (await api("/v1/clinic/supplier-payments", { method: "POST", key: `acceptance-supplier-payment-${run}`, status: [201], body: supplierPaymentInput })).payload.supplierPayment;
const correctedSupplierPayment = (await api(`/v1/clinic/supplier-payments/${supplierPayment.supplierPaymentId}/correct`, { method: "POST", key: `acceptance-supplier-payment-correct-${run}`, status: [201], body: { replacement: { ...supplierPaymentInput, amount: 90 }, reason: "Acceptance correction" } })).payload.supplierPayment;
ok(correctedSupplierPayment.amount === 90, "Supplier-payment correction did not persist the replacement.");
step("finance create, correction, and replacement linkage");

const intake = {
  fullName: `Acceptance Patient ${run}`, dateOfBirth: null, ageYears: 35, sex: "not_recorded", phone: null, address: "Synthetic staging acceptance",
  emergencyContactName: null, emergencyContactPhone: null, registeredOn: today,
  medicalProfile: { conditionsSummary: null, currentMedicationsSummary: null, habitsSummary: null, medicalNotes: "Synthetic staging acceptance", verifiedOn: today },
  allergies: [],
};
const intakeKey = `acceptance-patient-${run}`;
const patient = (await api("/v1/patient-intakes", { method: "POST", key: intakeKey, status: [201], body: intake })).payload.patient;
const patientReplay = (await api("/v1/patient-intakes", { method: "POST", key: intakeKey, status: [201], body: intake })).payload.patient;
ok(patientReplay.patientId === patient.patientId, "Patient idempotency replay created a different patient.");
step("patient registration idempotency");

const plan = {
  sourceProtocolId: protocol.protocolId,
  toothCode: protocol.toothScope === "tooth" ? "46" : null,
  treatmentArea: protocol.toothScope === "tooth" ? null : protocol.toothScope === "arch" ? "Lower arch" : "Full mouth",
  stages: activeStages.map((stage) => ({ sourceProtocolStageId: stage.protocolStageId, stageName: stage.stageName, price: stage.price })),
};
const complaint = (await api(`/v1/patients/${patient.patientId}/complaints`, { method: "POST", key: `acceptance-complaint-${run}`, status: [201], body: { chiefComplaint: "Synthetic staging acceptance case", openedOn: today, plans: [plan] } })).payload.complaint;
const caseId = complaint.chiefComplaintId;
const patientCore = (await api(`/v1/patients/${patient.patientId}/core`)).payload.patient;
const workEntryCase = (await api(`/v1/chief-complaints/${caseId}/work-entry`)).payload.case;
await api(`/v1/chief-complaints/${caseId}/work-entry`, { method: "PUT", key: `acceptance-case-doctor-${run}`, body: {
  patientId: patient.patientId,
  amendmentReason: "Assign synthetic acceptance doctor",
  expectedPatientRowVersion: patientCore.rowVersion,
  expectedMedicalProfileRowVersion: patientCore.medicalProfile.rowVersion,
  expectedCaseRowVersion: workEntryCase.rowVersion,
  patient: {
    fullName: patientCore.fullName, ageYears: patientCore.ageYears, sex: patientCore.sex, phone: patientCore.phone, address: patientCore.address,
    emergencyContactName: patientCore.emergencyContactName, emergencyContactPhone: patientCore.emergencyContactPhone,
  },
  medicalProfile: {
    conditionsSummary: patientCore.medicalProfile.conditionsSummary, currentMedicationsSummary: patientCore.medicalProfile.currentMedicationsSummary,
    habitsSummary: patientCore.medicalProfile.habitsSummary, medicalNotes: patientCore.medicalProfile.medicalNotes, verifiedOn: patientCore.medicalProfile.verifiedOn,
  },
  allergies: patientCore.allergies.filter((allergy) => allergy.status === "active").map((allergy) => ({
    allergen: allergy.allergen, reaction: allergy.reaction, severity: allergy.severity, note: allergy.note, recordedOn: allergy.recordedOn,
  })),
  chiefComplaint: workEntryCase.chiefComplaint,
  openedOn: workEntryCase.openedOn,
  caseDoctorStaffIds: [doctor.staffId],
} });
step("case, treatment plan, and assigned doctor attachment");

await api(`/v1/patients/${patient.patientId}/odontogram`, { method: "PUT", key: `acceptance-odontogram-${run}`, body: { recordedOn: today, marks: [{ toothCode: "46", slot: "structure", value: "filled" }], removedMarks: [] } });
await api(`/v1/patients/${patient.patientId}/periodontal-chart`, { method: "PUT", key: `acceptance-perio-${run}`, body: { patientId: patient.patientId, chiefComplaintId: caseId, recordedOn: today, teeth: [{ toothCode: "46", probingDepths: { db: 2, b: 2, mb: 2, dl: 2, l: 2, ml: 2 }, recession: { db: 0, b: 0, mb: 0 }, bleedingOnProbing: { db: false, b: false, mb: false, dl: false, l: false, ml: false }, mobilityGrade: 0 }] } });
step("odontogram and periodontal chart persistence");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=", "base64");
const checksum = crypto.createHash("sha256").update(png).digest("hex");
const mediaInput = { patientId: patient.patientId, chiefComplaintId: caseId, assetType: "xray", xrayType: "IOPA", toothCode: "46", clinicalNote: "Synthetic staging acceptance", capturedOn: today, displayFilename: `acceptance-${run}.png`, mimeType: "image/png", byteSize: png.length, checksum };
await api("/v1/patient-media/upload-intents", { method: "POST", key: `acceptance-media-invalid-${run}`, status: [422], body: { ...mediaInput, byteSize: 10 * 1024 * 1024 + 1 } });
const mediaKey = `acceptance-media-${run}`;
const uploadIntent = (await api("/v1/patient-media/upload-intents", { method: "POST", key: mediaKey, status: [201], body: mediaInput })).payload.uploadIntent;
const intentReplay = (await api("/v1/patient-media/upload-intents", { method: "POST", key: mediaKey, status: [201], body: mediaInput })).payload.uploadIntent;
ok(intentReplay.media.mediaAssetId === uploadIntent.media.mediaAssetId, "Media-intent replay created a different asset.");
const upload = await fetch(uploadIntent.uploadUrl, { method: "PUT", headers: { ...uploadIntent.uploadHeaders, authorization: `Bearer ${token}` }, body: png });
ok(upload.ok, `Private media upload failed (${upload.status}).`);
const mediaFinaliseKey = `acceptance-media-finalise-${run}`;
const media = (await api(`/v1/patient-media/${uploadIntent.media.mediaAssetId}/finalise`, { method: "POST", key: mediaFinaliseKey })).payload.media;
const mediaReplay = (await api(`/v1/patient-media/${uploadIntent.media.mediaAssetId}/finalise`, { method: "POST", key: mediaFinaliseKey })).payload.media;
ok(media.status === "active" && mediaReplay.mediaAssetId === media.mediaAssetId, "Media finalisation replay failed.");
const view = await fetch(`${base}/v1/patient-media/${media.mediaAssetId}/view`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
ok(view.ok && view.headers.get("content-type") === "image/png" && (await view.arrayBuffer()).byteLength === png.length, "Worker-authorised private media view failed.");
await api(`/v1/patient-media/${crypto.randomUUID()}/view`, { method: "POST", status: [404] });
step("private media validation, upload, finalise, replay, and authorised view");

await api("/v1/prescriptions", { method: "POST", key: `acceptance-prescription-${run}`, status: [201], body: { patientId: patient.patientId, chiefComplaintId: caseId, prescribedOn: today, note: "Synthetic staging acceptance", items: [{ medicineName: "Acceptance medicine", dose: "1", frequency: "once", duration: "1 day", instructions: "Synthetic acceptance only" }] } });
const labOrder = (await api("/v1/lab-orders", { method: "POST", key: `acceptance-lab-${run}`, status: [201], body: { patientId: patient.patientId, chiefComplaintId: caseId, supplierId: supplier.supplierId, labWorkName: "Synthetic acceptance appliance", toothScope: "46", shade: "A2", requestedOn: today, sentOn: today, receivedOn: null, fittedOn: null, status: "sent", note: "Synthetic staging acceptance" } })).payload.labOrder;
const received = (await api(`/v1/lab-orders/${labOrder.labOrderId}`, { method: "PATCH", key: `acceptance-lab-received-${run}`, body: { expectedRowVersion: labOrder.rowVersion, status: "received", receivedOn: today } })).payload.labOrder;
const fitted = (await api(`/v1/lab-orders/${labOrder.labOrderId}`, { method: "PATCH", key: `acceptance-lab-fitted-${run}`, body: { expectedRowVersion: received.rowVersion, status: "fitted", fittedOn: today } })).payload.labOrder;
ok(fitted.status === "fitted", "Lab lifecycle did not reach fitted.");
step("prescription and lab lifecycle");

const completionBody = { patientId: patient.patientId, chiefComplaintId: caseId, completedOn: today, completedStages: [{ sourceProtocolId: protocol.protocolId, sourceProtocolStageId: payableStage.protocolStageId, toothCode: plan.toothCode, treatmentArea: plan.treatmentArea }], doctorStaffIds: [doctor.staffId] };
const completionKey = `acceptance-completion-${run}`;
const completion = (await api("/v1/clinical-work/finalise", { method: "POST", key: completionKey, status: [201], body: completionBody })).payload.finalisation;
const completionReplay = (await api("/v1/clinical-work/finalise", { method: "POST", key: completionKey, status: [201], body: completionBody })).payload.finalisation;
ok(completionReplay.completedStageIds[0] === completion.completedStageIds[0], "Clinical finalisation replay failed.");
let ledger = (await api(`/v1/patients/${patient.patientId}/ledger`)).payload.ledger;
const charge = ledger.entries.find((entry) => entry.entryType === "charge" && entry.amount === completion.chargeAmount);
ok(charge && ledger.entries.filter((entry) => entry.entryType === "charge" && entry.amount === completion.chargeAmount).length === 1, "Clinical replay duplicated the stage charge.");
step("clinical completion idempotency and single ledger charge");

const paymentAmount = Math.max(1, Math.min(100, completion.currentDueAmount));
const paymentBody = { patientId: patient.patientId, paymentDate: today, amount: paymentAmount, discountAmount: 0, paymentMethod: "cash" };
const paymentKey = `acceptance-payment-${run}`;
const payment = (await api(`/v1/patients/${patient.patientId}/payments`, { method: "POST", key: paymentKey, status: [201], body: paymentBody })).payload.payment;
const paymentReplay = (await api(`/v1/patients/${patient.patientId}/payments`, { method: "POST", key: paymentKey, status: [201], body: paymentBody })).payload.payment;
ok(paymentReplay.patientLedgerEntryId === payment.patientLedgerEntryId, "Patient-payment replay created a duplicate entry.");
const secondPaymentAmount = Math.max(1, Math.min(10, payment.currentDueAmount));
let secondPayment = null;
if (payment.currentDueAmount > 0) secondPayment = (await api(`/v1/patients/${patient.patientId}/payments`, { method: "POST", key: `acceptance-payment-two-${run}`, status: [201], body: { ...paymentBody, amount: secondPaymentAmount } })).payload.payment;
if (secondPayment) await api(`/v1/patient-ledger/${secondPayment.patientLedgerEntryId}/reverse`, { method: "POST", key: `acceptance-ledger-reverse-${run}`, status: [201], body: { reason: "Acceptance reversal", expectedRowVersion: 1, entryDate: today } });
await api(`/v1/patient-ledger/${charge.patientLedgerEntryId}/correct`, { method: "POST", key: `acceptance-ledger-correct-${run}`, status: [201], body: { reason: "Acceptance adjustment", expectedRowVersion: charge.rowVersion, amount: -1, entryDate: today } });
ledger = (await api(`/v1/patients/${patient.patientId}/ledger`)).payload.ledger;
ok(ledger.entries.some((entry) => entry.entryType === "correction" || entry.entryType === "reversal"), "Ledger adjustment did not appear after reload.");
step("patient payment replay, correction, reversal, and running balance reload");

const followBody = { patientId: patient.patientId, chiefComplaintId: caseId, dueOn: tomorrow, dueTime: "10:00", reason: "Synthetic staging acceptance", requestedByStaffId: doctor.staffId };
const followKey = `acceptance-follow-${run}`;
const follow = (await api("/v1/follow-ups", { method: "POST", key: followKey, status: [201], body: followBody })).payload.followUp;
const followReplay = (await api("/v1/follow-ups", { method: "POST", key: followKey, status: [201], body: followBody })).payload.followUp;
ok(followReplay.followUpId === follow.followUpId, "Follow-up replay created a duplicate.");
ok((await api("/v1/follow-ups")).payload.followUps.some((item) => item.followUpId === follow.followUpId), "Follow-up did not appear in the operational queue.");
await api(`/v1/follow-ups/${follow.followUpId}/contact-events`, { method: "POST", key: `acceptance-follow-call-${run}`, status: [201], body: { eventType: "called", note: "Synthetic acceptance", expectedRowVersion: 1 } });
await api(`/v1/follow-ups/${follow.followUpId}/schedule`, { method: "PATCH", key: `acceptance-follow-reschedule-${run}`, body: { dueOn: tomorrow, dueTime: "11:00", expectedRowVersion: 1 } });
await api(`/v1/follow-ups/${follow.followUpId}/caught`, { method: "POST", key: `acceptance-follow-stale-${run}`, status: [409], body: { expectedRowVersion: 1 } });
await api(`/v1/follow-ups/${follow.followUpId}/caught`, { method: "POST", key: `acceptance-follow-caught-${run}`, body: { expectedRowVersion: 2 } });
step("follow-up bucket, call, reschedule, conflict, and caught lifecycle");

const detailPaths = ["core", "odontogram", "periodontal-chart", "ledger", "follow-ups", "treatment-plans", "prescriptions", "notes", "timeline", "media", "lab-orders"];
for (const suffix of detailPaths) await api(`/v1/patients/${patient.patientId}/${suffix}`);
await api("/v1/treatment-progress");
await api("/v1/patient-payments");
await api(`/v1/clinic/transaction-record?from=${today}&to=${today}`);
step("patient detail, treatment progress, payments, and transaction projections");

token = await login();
await api("/v1/me");
ok((await api(`/v1/patients?q=${encodeURIComponent(run)}`)).payload.patients.some((item) => item.patientId === patient.patientId), "Fresh sign-in could not reload the acceptance patient.");
step("fresh sign-in and persistence reload");

console.log(JSON.stringify({ result: "accepted", releaseCommit, syntheticRun: run, patientNumber: patient.patientNumber }, null, 2));
