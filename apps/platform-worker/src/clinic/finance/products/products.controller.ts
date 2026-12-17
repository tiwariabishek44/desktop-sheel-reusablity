import { resolveClinicActor, ClinicAuthorizationError } from "../../auth/clinicAuth.service";
import { requireClinicCapability } from "../../auth/clinicAccess";
import type { TenantBoundEnv } from "../../../shared/env";
import { fail, json } from "../../../shared/http";
import {
  changeProduct,
  createProduct,
  listProducts,
  parseProductUpdateInput,
  parseProductWriteInput,
  ProductDomainError,
} from "./products.service";

function productError(request: Request, env: TenantBoundEnv, cause: unknown): Response {
  if (cause instanceof ClinicAuthorizationError) return fail(request, env, cause.status, cause.code, cause.message);
  if (cause instanceof ProductDomainError) return fail(request, env, cause.status, cause.code, cause.message);
  return fail(request, env, 500, "product_unavailable", "The product catalogue is temporarily unavailable. Please try again later.");
}

async function requestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ProductDomainError(422, "invalid_product_input", "A valid JSON product is required.");
  }
}

function command(request: Request) {
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 128) {
    throw new ProductDomainError(422, "invalid_product_input", "An Idempotency-Key is required.");
  }
  return { idempotencyKey, requestId: crypto.randomUUID() };
}

export async function getProductList(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ products: await listProducts(actor) }, request, env);
  } catch (cause) {
    return productError(request, env, cause);
  }
}

export async function postProduct(request: Request, env: TenantBoundEnv): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ product: await createProduct(actor, parseProductWriteInput(await requestBody(request)), command(request)) }, request, env, 201);
  } catch (cause) {
    return productError(request, env, cause);
  }
}

export async function patchProduct(request: Request, env: TenantBoundEnv, productId: string): Promise<Response> {
  try {
    const actor = await resolveClinicActor(request, env);
    requireClinicCapability(actor, "finance.manage");
    return json({ product: await changeProduct(actor, productId, parseProductUpdateInput(await requestBody(request)), command(request)) }, request, env);
  } catch (cause) {
    return productError(request, env, cause);
  }
}
