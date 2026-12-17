import { describe, expect, it } from "vitest";
import { parseClinicRoute, routeForTab, serializeClinicRoute } from "./clinicRouteState";
import { inProgressStepForTab, startCaseStepForTab, tabForInProgressStep, tabForStartCaseStep } from "../../features/work-entry/workEntryRouteState";

describe("clinic URL-backed route state", () => {
  it("defaults malformed or missing tabs to Follow-ups without retaining unrelated state", () => {
    const route = parseClinicRoute(new URLSearchParams("tab=removed-module&patientId=secret&date=2026-09-29"));
    expect(route).toMatchObject({ tab: "followups", area: "Follow-ups", params: {} });
    expect(route.wasCanonical).toBe(false);
  });

  it("preserves only the declared stable detail/filter parameters across a refresh", () => {
    const route = parseClinicRoute(new URLSearchParams("tab=patients&patientId=p-1&subpage=ledger&month=2026-09&unsafe=drop"));
    expect(route.params).toEqual({ patientId: "p-1", subpage: "ledger", month: "2026-09" });
    expect(serializeClinicRoute(route).toString()).toBe("tab=patients&patientId=p-1&subpage=ledger&month=2026-09");
  });

  it("drops stale detail state when navigation changes area, which keeps Back/Forward URLs canonical", () => {
    const route = routeForTab("finance/products", { patientId: "p-1", productId: "product-1", search: "gloves" });
    expect(route.params).toEqual({ productId: "product-1", search: "gloves" });
    expect(serializeClinicRoute(route).toString()).toBe("tab=finance%2Fproducts&productId=product-1&search=gloves");
  });

  it("preserves the Work Entry case and active Recall step across refresh", () => {
    const route = parseClinicRoute(new URLSearchParams("tab=work-entry&patientId=p-1&caseId=c-1&workTab=recall&status=closed"));
    expect(route.params).toEqual({ patientId: "p-1", caseId: "c-1", workTab: "recall", status: "closed" });
    expect(serializeClinicRoute(route).toString()).toBe("tab=work-entry&patientId=p-1&caseId=c-1&workTab=recall&status=closed");
    expect(inProgressStepForTab(route.params.workTab)).toBe(6);
    expect(tabForInProgressStep(6)).toBe("recall");
  });

  it("preserves the in-progress Work Entry review screen across refresh", () => {
    expect(inProgressStepForTab("review")).toBe(7);
    expect(tabForInProgressStep(7)).toBe("review");
  });

  it("keeps Admin payment, recall, and review as separate in-progress route steps", () => {
    expect(inProgressStepForTab("payment", true)).toBe(6);
    expect(inProgressStepForTab("recall", true)).toBe(7);
    expect(inProgressStepForTab("review", true)).toBe(8);
    expect(tabForInProgressStep(6, true)).toBe("payment");
    expect(tabForInProgressStep(7, true)).toBe("recall");
    expect(tabForInProgressStep(8, true)).toBe("review");
  });

  it("preserves the open-case Work Entry review screen across refresh", () => {
    expect(startCaseStepForTab("review")).toBe(6);
    expect(tabForStartCaseStep(6)).toBe("review");
  });

  it("routes legacy pending lab links into the unified Lab Tracker", () => {
    const route = parseClinicRoute(new URLSearchParams("tab=labs%2Fpending&page=2&status=Sent"));
    expect(route).toMatchObject({ tab: "labs/pending", area: "Lab Tracker", params: { page: "2" } });
    expect(serializeClinicRoute(route).toString()).toBe("tab=labs%2Fpending&page=2");
  });
});
