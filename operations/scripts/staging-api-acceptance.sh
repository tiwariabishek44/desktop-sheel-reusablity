#!/usr/bin/env bash
# Curl-based local/staging API acceptance. It never deploys, changes
# configuration, or prints Firebase credentials/tokens. Each target has an
# explicit URL guard so a test cannot drift onto production infrastructure.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
target="${DENTMITRA_ACCEPTANCE_TARGET:-staging}"
case "$target" in
  local) flavour_file="$repo_root/apps/clinic-web/environments/local.env" ;;
  staging) flavour_file="$repo_root/apps/clinic-web/environments/staging.env" ;;
  *) echo "DENTMITRA_ACCEPTANCE_TARGET must be local or staging." >&2; exit 2 ;;
esac
mode="${DENTMITRA_ACCEPTANCE_MODE:-${DENTMITRA_STAGING_MODE:-readonly}}"
if [[ "$mode" != "readonly" && "$mode" != "write" ]]; then
  echo "DENTMITRA_ACCEPTANCE_MODE must be readonly or write." >&2
  exit 2
fi

if [[ ! -r "$flavour_file" ]]; then
  echo "Staging flavour configuration is unavailable; cannot derive the staging API URL." >&2
  exit 2
fi

read_flavour() {
  node - "$flavour_file" "$1" <<'NODE'
const fs = require("fs");
const [file, key] = process.argv.slice(2);
const row = fs.readFileSync(file, "utf8").split(/\r?\n/).find((line) => line.startsWith(`${key}=`));
if (!row) process.exit(1);
process.stdout.write(row.slice(key.length + 1));
NODE
}

api_base="$(read_flavour NEXT_PUBLIC_API_BASE_URL)"
firebase_api_key="$(read_flavour NEXT_PUBLIC_FIREBASE_API_KEY)"
if [[ "$target" == "local" && "$api_base" != "http://127.0.0.1:8787" ]]; then
  echo "Refusing to run: local flavour does not point to the isolated local Worker." >&2
  exit 2
fi
if [[ "$target" == "staging" && ! "$api_base" =~ ^https://[a-z0-9-]*cloudfare-staging[a-z0-9.-]*\.workers\.dev$ ]]; then
  echo "Refusing to run: staging flavour does not point to the expected cloudfare-staging Worker." >&2
  exit 2
fi

test_email="${DENTMITRA_ACCEPTANCE_TEST_EMAIL:-${DENTMITRA_STAGING_TEST_EMAIL:-}}"
test_password="${DENTMITRA_ACCEPTANCE_TEST_PASSWORD:-${DENTMITRA_STAGING_TEST_PASSWORD:-}}"
if [[ -z "$test_email" || -z "$test_password" ]]; then
  echo "Missing disposable acceptance credentials. Set DENTMITRA_ACCEPTANCE_TEST_EMAIL and DENTMITRA_ACCEPTANCE_TEST_PASSWORD; values are never read from or printed by this runner." >&2
  exit 2
fi

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
last_body="$scratch/last.json"
last_status=""
pass_count=0

fail() { echo "FAIL: $1" >&2; exit 1; }
json_value() {
  node - "$last_body" "$1" <<'NODE'
const fs = require("fs");
const [file, path] = process.argv.slice(2);
let value = JSON.parse(fs.readFileSync(file, "utf8"));
for (const key of path.split(".")) value = value?.[key];
if (value === undefined || value === null) process.exit(1);
if (typeof value === "object") process.stdout.write(JSON.stringify(value));
else process.stdout.write(String(value));
NODE
}
assert_field() { json_value "$1" >/dev/null || fail "response from the current request did not contain $1"; }
assert_value() {
  local actual
  actual="$(json_value "$1")" || fail "response from the current request did not contain $1"
  [[ "$actual" == "$2" ]] || fail "expected $1 to equal $2, received $actual"
}
array_item_field() {
  node - "$last_body" "$1" "$2" "$3" "$4" <<'NODE'
const fs = require("fs");
const [file, path, matchField, matchValue, resultField] = process.argv.slice(2);
let value = JSON.parse(fs.readFileSync(file, "utf8"));
for (const key of path.split(".")) value = value?.[key];
if (!Array.isArray(value)) process.exit(1);
const row = value.find((item) => String(item?.[matchField]) === matchValue);
const result = row?.[resultField];
if (result === undefined || result === null) process.exit(1);
process.stdout.write(typeof result === "object" ? JSON.stringify(result) : String(result));
NODE
}
assert_status() {
  if [[ "$last_status" != "$1" ]]; then
    local safe_error
    safe_error="$(node - "$last_body" <<'NODE'
const fs = require("fs");
try {
  const value = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const code = typeof value?.error?.code === "string" ? value.error.code : "unavailable";
  const message = typeof value?.error?.message === "string" ? value.error.message.replace(/[\r\n]+/g, " ").slice(0, 240) : "unavailable";
  process.stdout.write(`${code}: ${message}`);
} catch { process.stdout.write("unavailable"); }
NODE
)"
    fail "expected HTTP $1, received $last_status ($safe_error) for current request"
  fi
}

request() {
  local label="$1" method="$2" path="$3" expected="$4" payload="${5:-}" auth="${6:-yes}"
  local args=(--silent --show-error --request "$method" --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60)
  if [[ "$auth" == "yes" ]]; then args+=(--header "authorization: Bearer $id_token"); fi
  if [[ -n "$payload" ]]; then args+=(--header "content-type: application/json" --data "$payload"); fi
  last_status="$(curl "${args[@]}" "$api_base$path")" || fail "$label could not reach staging (curl transport failure)"
  assert_status "$expected"
  pass_count=$((pass_count + 1))
  echo "PASS [$last_status] $label"
}

# A public health check and unauthenticated denial must work before a token is
# obtained. The token response stays in a private temporary file.
request "$target health" GET /health 200 '' no
assert_field service
request "clinic session rejects missing authentication" GET /v1/me 401 '' no
assert_field error.code

login_body="$scratch/firebase-login.json"
login_status="$(curl --silent --show-error --request POST --output "$login_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header 'content-type: application/json' --data "{\"email\":\"$test_email\",\"password\":\"$test_password\",\"returnSecureToken\":true}" "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$firebase_api_key")" || fail "Firebase authentication could not reach its endpoint"
[[ "$login_status" == "200" ]] || fail "Firebase authentication failed (HTTP $login_status); verify the disposable acceptance account."
id_token="$(node - "$login_body" <<'NODE'
const fs = require("fs"); const value = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (typeof value.idToken !== "string" || !value.idToken) process.exit(1); process.stdout.write(value.idToken);
NODE
)" || fail "Firebase staging authentication did not return an ID token."

request "clinic session" GET /v1/me 200
assert_field session.clinic.tenantId
assert_field session.clinicUser.clinicUserId
if [[ "$target" == "local" ]]; then
  request "clinic user is denied platform-admin API" GET /v1/platform/dashboard 401
  assert_value error.code platform_auth_required
else
  request "clinic user is denied platform-admin API" GET /v1/platform/dashboard 403
  assert_value error.code platform_access_denied
fi

last_status="$(curl --silent --show-error --request GET --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header 'authorization: Bearer invalid-staging-token' "$api_base/v1/me")" || fail "invalid-token denial check could not reach staging"
assert_status 401; assert_value error.code clinic_auth_required; pass_count=$((pass_count + 1)); echo "PASS [401] clinic session rejects invalid token"

# Expected failures are sent with an idempotency key when they are mutation
# routes, so a 422 proves request validation rather than merely a missing-key
# precondition. These calls are non-mutating.
invalid_request() {
  local label="$1" method="$2" path="$3" expected="$4" payload="${5:-}"
  local args=(--silent --show-error --request "$method" --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header "authorization: Bearer $id_token" --header "idempotency-key: invalid-$RANDOM")
  if [[ -n "$payload" ]]; then args+=(--header "content-type: application/json" --data "$payload"); fi
  last_status="$(curl "${args[@]}" "$api_base$path")" || fail "$label could not reach staging"
  assert_status "$expected"; assert_field error.code; pass_count=$((pass_count + 1)); echo "PASS [$last_status] $label"
}
invalid_request "product validation" POST /v1/clinic/products 422 '{"name":"","category":"invalid","unit":"piece","note":null,"active":true}'
invalid_request "appointment validation" POST /v1/appointments 422 '{}'
invalid_request "calendar range validation" GET '/v1/calendar-tasks?from=2026-02-31&to=2026-03-01' 422
invalid_request "patient intake validation" POST /v1/patient-intakes 422 '{}'
invalid_request "tenant-scoped unknown patient" GET /v1/patients/11111111-1111-4111-8111-111111111111/core 404

# These are the active collection/read-model endpoints. They provide a safe
# staging smoke pass without altering clinic records.
readonly_routes=(
  "/v1/clinic/staff"
  "/v1/clinic/products"
  "/v1/clinic/suppliers"
  "/v1/clinic/operating-expenses"
  "/v1/clinic/purchases"
  "/v1/clinic/supplier-payments"
  "/v1/clinic/salary-payouts"
  "/v1/clinic/transaction-record"
  "/v1/lab-orders"
  "/v1/treatment-protocols"
  "/v1/appointments?date=$(date -u +%F)"
  "/v1/calendar-tasks?from=$(date -u +%F)&to=$(date -u -d '+7 days' +%F)"
  "/v1/clinic/profile"
  "/v1/clinic/users"
  "/v1/patients?q=dentmitra-acceptance"
  "/v1/work-entry/cases"
  "/v1/treatment-progress"
  "/v1/patient-payments"
  "/v1/follow-ups"
)
for route in "${readonly_routes[@]}"; do request "authenticated read $route" GET "$route" 200; done

# Exercise every registered protected method/path against the deployed Worker.
# No Authorization header or request body is sent, so mutation handlers cannot
# alter data. The executable local auth matrix is the canonical route inventory;
# a deployed 404/405 here means local route code and staging dispatch have
# drifted. Keep collecting failures so one missing route cannot hide another.
route_inventory="$repo_root/apps/platform-worker/test/route-contract/workerAuthMatrix.test.ts"
[[ -r "$route_inventory" ]] || fail "executable Worker route inventory is unavailable"
route_sweep_total=0
route_sweep_passed=0
route_sweep_failed=0
while IFS=$'\t' read -r route_method route_path expected_code; do
  route_sweep_total=$((route_sweep_total + 1))
  last_status="$(curl --silent --show-error --request "$route_method" --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 "$api_base$route_path")" || fail "route dispatch sweep could not reach staging"
  actual_code="$(node - "$last_body" <<'NODE'
const fs = require("fs");
try { process.stdout.write(JSON.parse(fs.readFileSync(process.argv[2], "utf8"))?.error?.code ?? "missing_code"); }
catch { process.stdout.write("non_json"); }
NODE
)"
  if [[ "$last_status" == "401" && "$actual_code" == "$expected_code" ]]; then
    route_sweep_passed=$((route_sweep_passed + 1))
    pass_count=$((pass_count + 1))
  else
    route_sweep_failed=$((route_sweep_failed + 1))
    echo "FAIL [$last_status/$actual_code] deployed dispatch $route_method $route_path (expected 401/$expected_code)" >&2
  fi
done < <(node - "$route_inventory" <<'NODE'
const fs = require("fs");
const source = fs.readFileSync(process.argv[2], "utf8");
const id = "11111111-1111-4111-8111-111111111111";
const id2 = "22222222-2222-4222-8222-222222222222";
const entry = /\["(GET|POST|PUT|PATCH)",\s*(?:"([^"]+)"|`([^`]+)`),\s*"(clinic_auth_required|platform_auth_required)"\]/g;
let match;
while ((match = entry.exec(source))) {
  const path = (match[2] ?? match[3]).replaceAll("${id}", id).replaceAll("${id2}", id2);
  process.stdout.write(`${match[1]}\t${path}\t${match[4]}\n`);
}
NODE
)
echo "Worker route dispatch sweep: $route_sweep_passed/$route_sweep_total protected endpoints reached the expected auth boundary."
[[ "$route_sweep_failed" == "0" ]] || fail "$route_sweep_failed deployed Worker route(s) did not match the executable local inventory"

# The write suite is opt-in because it creates isolated, clearly named staging
# records. Finance facts are voided; patient clinical facts are append-only and
# are intentionally reported rather than deleted.
if [[ "$mode" == "write" ]]; then
  run_id="acceptance-$(date -u +%Y%m%dT%H%M%SZ)-$RANDOM"
  today="$(date -u +%F)"
  command_key() { printf '%s-%s-%s' "$run_id" "$1" "$RANDOM"; }
  write_keyed() {
    local label="$1" method="$2" path="$3" expected="$4" payload="$5" key="$6"
    local args=(--silent --show-error --request "$method" --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header "authorization: Bearer $id_token" --header 'content-type: application/json' --header "idempotency-key: $key" --data "$payload")
    last_status="$(curl "${args[@]}" "$api_base$path")" || fail "$label could not reach staging"
    assert_status "$expected"; pass_count=$((pass_count + 1)); echo "PASS [$last_status] $label"
  }
  write() {
    local key; key="$(command_key "$1")"
    write_keyed "$1" "$2" "$3" "$4" "$5" "$key"
  }
  upload_file() {
    local label="$1" path="$2" file="$3" mime="$4"
    last_status="$(curl --silent --show-error --request PUT --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header "authorization: Bearer $id_token" --header "content-type: $mime" --data-binary "@$file" "$api_base$path")" || fail "$label could not reach staging"
    assert_status 204; pass_count=$((pass_count + 1)); echo "PASS [204] $label"
  }
  download_file() {
    local label="$1" path="$2" file="$3"
    last_status="$(curl --silent --show-error --request POST --output "$file" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header "authorization: Bearer $id_token" "$api_base$path")" || fail "$label could not reach staging"
    [[ "$last_status" == "200" ]] || fail "$label expected HTTP 200, received $last_status"
    pass_count=$((pass_count + 1)); echo "PASS [200] $label"
  }

  request_with_token() {
    local label="$1" token="$2" method="$3" path="$4" expected="$5"
    last_status="$(curl --silent --show-error --request "$method" --output "$last_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header "authorization: Bearer $token" "$api_base$path")" || fail "$label could not reach staging"
    assert_status "$expected"; pass_count=$((pass_count + 1)); echo "PASS [$last_status] $label"
  }

  request "read clinic profile before safe persistence check" GET /v1/clinic/profile 200
  profile_version="$(json_value profile.rowVersion)"
  profile_payload="$(node - "$last_body" <<'NODE'
const profile = JSON.parse(require("fs").readFileSync(process.argv[2], "utf8")).profile;
process.stdout.write(JSON.stringify({
  displayName: profile.displayName,
  legalName: profile.legalName,
  address: profile.address,
  phone: profile.phone,
  email: profile.email,
  timezone: profile.timezone,
  currency: profile.currency,
  patientNumberPrefix: profile.patientNumberPrefix,
  expectedRowVersion: profile.rowVersion,
}));
NODE
)"
  profile_key="$(command_key clinic-profile)"
  write_keyed "persist clinic profile through admin route" PATCH /v1/clinic/profile 200 "$profile_payload" "$profile_key"
  assert_value profile.rowVersion "$((profile_version + 1))"
  write_keyed "replay clinic profile update" PATCH /v1/clinic/profile 200 "$profile_payload" "$profile_key"
  request "verify clinic profile after fresh read" GET /v1/clinic/profile 200
  assert_value profile.rowVersion "$((profile_version + 1))"

  if [[ "$target" == "staging" ]]; then
  synthetic_login_name="dentmitra-${run_id//[^a-zA-Z0-9]/-}"
  synthetic_login_password="Dm!${RANDOM}${RANDOM}a"
  changed_login_password="${synthetic_login_password}Z9!"
  write "create synthetic clinic login" POST /v1/clinic/users 201 "{\"displayName\":\"DentMitra $run_id Login\",\"loginName\":\"$synthetic_login_name\",\"role\":\"doctor\",\"password\":\"$synthetic_login_password\"}"
  clinic_user_id="$(json_value user.clinicUserId)"; clinic_user_version="$(json_value user.rowVersion)"; synthetic_login_email="$(json_value user.username)"
  write "change synthetic clinic login password" POST "/v1/clinic/users/$clinic_user_id/password" 200 "{\"password\":\"$changed_login_password\"}"
  assert_value changed true
  synthetic_login_body="$scratch/synthetic-login.json"
  synthetic_login_payload="$(SYNTHETIC_LOGIN_EMAIL="$synthetic_login_email" SYNTHETIC_LOGIN_PASSWORD="$changed_login_password" node -e 'process.stdout.write(JSON.stringify({email:process.env.SYNTHETIC_LOGIN_EMAIL,password:process.env.SYNTHETIC_LOGIN_PASSWORD,returnSecureToken:true}))')"
  synthetic_login_status="$(curl --silent --show-error --request POST --output "$synthetic_login_body" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header 'content-type: application/json' --data "$synthetic_login_payload" "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$firebase_api_key")" || fail "synthetic clinic login could not reach Firebase staging"
  [[ "$synthetic_login_status" == "200" ]] || fail "synthetic clinic login expected Firebase HTTP 200, received $synthetic_login_status"
  synthetic_id_token="$(node - "$synthetic_login_body" <<'NODE'
const payload = JSON.parse(require("fs").readFileSync(process.argv[2], "utf8"));
if (!payload.idToken) process.exit(2);
process.stdout.write(payload.idToken);
NODE
)" || fail "synthetic clinic login did not return an ID token"
  request_with_token "verify synthetic clinic login session" "$synthetic_id_token" GET /v1/me 200
  assert_value session.clinicUser.clinicUserId "$clinic_user_id"
  write "change synthetic clinic login role" PATCH "/v1/clinic/users/$clinic_user_id" 200 "{\"displayName\":\"DentMitra $run_id Login\",\"role\":\"reception\",\"status\":\"enabled\",\"expectedRowVersion\":$clinic_user_version}"
  clinic_user_version="$(json_value user.rowVersion)"
  write "reject stale clinic login update" PATCH "/v1/clinic/users/$clinic_user_id" 409 "{\"displayName\":\"DentMitra $run_id Login\",\"role\":\"doctor\",\"status\":\"enabled\",\"expectedRowVersion\":2}"
  assert_value error.code clinic_user_conflict
  write "disable synthetic clinic login" PATCH "/v1/clinic/users/$clinic_user_id" 200 "{\"displayName\":\"DentMitra $run_id Login\",\"role\":\"reception\",\"status\":\"disabled\",\"expectedRowVersion\":$clinic_user_version}"
  request "verify disabled clinic login in user directory" GET /v1/clinic/users 200
  [[ "$(array_item_field users clinicUserId "$clinic_user_id" status)" == "disabled" ]] || fail "disabled synthetic clinic login was not persisted"
  request_with_token "deny disabled clinic login" "$synthetic_id_token" GET /v1/me 403
  assert_value error.code clinic_access_denied
  synthetic_delete_status="$(curl --silent --show-error --request POST --output "$scratch/synthetic-delete.json" --write-out '%{http_code}' --connect-timeout 15 --max-time 60 --header 'content-type: application/json' --data "{\"idToken\":\"$synthetic_id_token\"}" "https://identitytoolkit.googleapis.com/v1/accounts:delete?key=$firebase_api_key")" || fail "synthetic Firebase cleanup could not reach its endpoint"
  [[ "$synthetic_delete_status" == "200" ]] || fail "synthetic Firebase cleanup expected HTTP 200, received $synthetic_delete_status"
  pass_count=$((pass_count + 1)); echo "PASS [200] delete disabled synthetic Firebase identity"
  else
    echo "SKIP local clinic-user lifecycle (requires the staging Control tenant mapping and protected Firebase Admin secret)"
  fi

  write "create synthetic doctor" POST /v1/clinic/staff 201 "{\"fullName\":\"DentMitra $run_id Doctor\",\"staffType\":\"doctor\",\"jobTitle\":\"Acceptance doctor\",\"phone\":null,\"email\":null,\"joinedOn\":\"$today\",\"baseSalaryAmount\":1000,\"status\":\"active\"}"
  staff_id="$(json_value staff.staffId)"; staff_version="$(json_value staff.rowVersion)"
  fixture_file="$scratch/acceptance.png"
  node - "$fixture_file" <<'NODE'
const fs = require("fs");
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
fs.writeFileSync(process.argv[2], Buffer.from(png, "base64"));
NODE
  fixture_size="$(wc -c < "$fixture_file" | tr -d ' ')"; fixture_checksum="$(sha256sum "$fixture_file" | awk '{print $1}')"
  write "create staff-document upload intent" POST "/v1/clinic/staff/$staff_id/documents" 201 "{\"documentType\":\"certificate\",\"displayFilename\":\"$run_id-certificate.png\",\"mimeType\":\"image/png\",\"byteSize\":$fixture_size,\"checksum\":\"$fixture_checksum\",\"expiresOn\":null}"
  staff_document_id="$(json_value uploadIntent.document.staffDocumentId)"
  upload_file "upload private staff-document bytes" "/v1/clinic/staff/$staff_id/documents/$staff_document_id/content" "$fixture_file" image/png
  write "finalise private staff document" POST "/v1/clinic/staff/$staff_id/documents/$staff_document_id/finalise" 200 '{}'
  staff_download="$scratch/staff-download.png"
  download_file "download private staff document" "/v1/clinic/staff/$staff_id/documents/$staff_document_id/download" "$staff_download"
  [[ "$(sha256sum "$staff_download" | awk '{print $1}')" == "$fixture_checksum" ]] || fail "downloaded staff document checksum did not match upload"
  write "withdraw private staff document" POST "/v1/clinic/staff/$staff_id/documents/$staff_document_id/withdraw" 204 '{"reason":"Staging acceptance cleanup"}'
  request "verify withdrawn staff document leaves active list" GET "/v1/clinic/staff/$staff_id/documents" 200
  if array_item_field documents staffDocumentId "$staff_document_id" status >/dev/null; then fail "withdrawn staff document remained in the active document list"; fi
  product_payload="{\"name\":\"DentMitra $run_id Product\",\"category\":\"consumable\",\"unit\":\"piece\",\"note\":\"staging acceptance\",\"active\":true}"
  product_key="$(command_key product-create)"
  write_keyed "create synthetic product" POST /v1/clinic/products 201 "$product_payload" "$product_key"
  product_id="$(json_value product.productId)"; product_version="$(json_value product.rowVersion)"
  write_keyed "replay synthetic product create" POST /v1/clinic/products 201 "$product_payload" "$product_key"
  assert_value product.productId "$product_id"
  write_keyed "reject changed product idempotency replay" POST /v1/clinic/products 409 "{\"name\":\"DentMitra $run_id Changed\",\"category\":\"consumable\",\"unit\":\"piece\",\"note\":null,\"active\":true}" "$product_key"
  assert_value error.code product_conflict
  write "create synthetic supplier" POST /v1/clinic/suppliers 201 "{\"name\":\"DentMitra $run_id Supplier\",\"supplierType\":\"both\",\"contactPerson\":null,\"phone\":null,\"email\":null,\"address\":null,\"openingBalanceAmount\":0,\"openingBalanceAsOf\":\"$today\",\"active\":true}"
  supplier_id="$(json_value supplier.supplierId)"; supplier_version="$(json_value supplier.rowVersion)"
  write "create synthetic expense" POST /v1/clinic/operating-expenses 201 "{\"expenseDate\":\"$today\",\"category\":\"other\",\"amount\":1,\"payee\":\"DentMitra $run_id\",\"paymentMethod\":\"cash\",\"paymentReference\":null,\"note\":\"staging acceptance\"}"
  expense_id="$(json_value operatingExpense.operatingExpenseId)"
  expense_reason="Staging acceptance expense correction"
  write "correct synthetic expense with audit reason" POST "/v1/clinic/operating-expenses/$expense_id/correct" 201 "{\"replacement\":{\"expenseDate\":\"$today\",\"category\":\"other\",\"amount\":2,\"payee\":\"DentMitra $run_id corrected\",\"paymentMethod\":\"cash\",\"paymentReference\":null,\"note\":\"staging acceptance corrected\"},\"reason\":\"$expense_reason\"}"
  corrected_expense_id="$(json_value operatingExpense.operatingExpenseId)"
  request "verify expense correction projection" GET /v1/clinic/operating-expenses 200
  if array_item_field operatingExpenses operatingExpenseId "$expense_id" status >/dev/null; then fail "corrected expense remained in the active projection"; fi
  [[ "$(array_item_field operatingExpenses operatingExpenseId "$corrected_expense_id" status)" == "recorded" ]] || fail "replacement expense was not persisted"
  write "void corrected synthetic expense" POST "/v1/clinic/operating-expenses/$corrected_expense_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "create synthetic purchase" POST /v1/clinic/purchases 201 "{\"supplierId\":\"$supplier_id\",\"purchaseDate\":\"$today\",\"invoiceNumber\":\"$run_id\",\"purchaseType\":\"product\",\"lines\":[{\"productId\":\"$product_id\",\"itemName\":\"DentMitra acceptance item\",\"quantity\":1,\"unit\":\"piece\",\"rate\":1,\"note\":null}],\"discountAmount\":0,\"note\":\"staging acceptance\"}"
  purchase_id="$(json_value purchase.purchaseId)"
  purchase_reason="Staging acceptance purchase correction"
  write "correct synthetic purchase with audit reason" POST "/v1/clinic/purchases/$purchase_id/correct" 201 "{\"replacement\":{\"supplierId\":\"$supplier_id\",\"purchaseDate\":\"$today\",\"invoiceNumber\":\"$run_id-corrected\",\"purchaseType\":\"product\",\"lines\":[{\"productId\":\"$product_id\",\"itemName\":\"DentMitra acceptance item\",\"quantity\":1,\"unit\":\"piece\",\"rate\":2,\"note\":null}],\"discountAmount\":0,\"note\":\"staging acceptance corrected\"},\"reason\":\"$purchase_reason\"}"
  corrected_purchase_id="$(json_value purchase.purchaseId)"
  request "verify purchase correction projection" GET /v1/clinic/purchases 200
  if array_item_field purchases purchaseId "$purchase_id" status >/dev/null; then fail "corrected purchase remained in the active projection"; fi
  [[ "$(array_item_field purchases purchaseId "$corrected_purchase_id" status)" == "recorded" ]] || fail "replacement purchase was not persisted"
  write "create synthetic supplier payment" POST /v1/clinic/supplier-payments 201 "{\"supplierId\":\"$supplier_id\",\"paymentDate\":\"$today\",\"amount\":1,\"paymentMethod\":\"cash\",\"paymentReference\":null,\"purchaseId\":\"$corrected_purchase_id\",\"paymentScope\":\"general\",\"note\":\"staging acceptance\"}"
  supplier_payment_id="$(json_value supplierPayment.supplierPaymentId)"
  supplier_payment_reason="Staging acceptance supplier-payment correction"
  write "correct synthetic supplier payment with audit reason" POST "/v1/clinic/supplier-payments/$supplier_payment_id/correct" 201 "{\"replacement\":{\"supplierId\":\"$supplier_id\",\"paymentDate\":\"$today\",\"amount\":1,\"paymentMethod\":\"cash\",\"paymentReference\":null,\"purchaseId\":\"$corrected_purchase_id\",\"paymentScope\":\"general\",\"note\":\"staging acceptance corrected\"},\"reason\":\"$supplier_payment_reason\"}"
  corrected_supplier_payment_id="$(json_value supplierPayment.supplierPaymentId)"
  request "verify supplier-payment correction projection" GET /v1/clinic/supplier-payments 200
  if array_item_field supplierPayments supplierPaymentId "$supplier_payment_id" status >/dev/null; then fail "corrected supplier payment remained in the active projection"; fi
  [[ "$(array_item_field supplierPayments supplierPaymentId "$corrected_supplier_payment_id" status)" == "recorded" ]] || fail "replacement supplier payment was not persisted"
  write "void corrected synthetic supplier payment" POST "/v1/clinic/supplier-payments/$corrected_supplier_payment_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "void corrected synthetic purchase" POST "/v1/clinic/purchases/$corrected_purchase_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "create synthetic salary payout" POST /v1/clinic/salary-payouts 201 "{\"staffId\":\"$staff_id\",\"payPeriod\":\"${today:0:7}\",\"payoutType\":\"other\",\"baseAmount\":1,\"bonusAmount\":0,\"paidOn\":\"$today\",\"paymentMethod\":\"cash\",\"paymentReference\":null,\"note\":\"staging acceptance\"}"
  payout_id="$(json_value salaryPayout.salaryPayoutId)"
  payout_reason="Staging acceptance salary correction"
  write "correct synthetic salary payout with audit reason" POST "/v1/clinic/salary-payouts/$payout_id/correct" 201 "{\"replacement\":{\"staffId\":\"$staff_id\",\"payPeriod\":\"${today:0:7}\",\"payoutType\":\"other\",\"baseAmount\":1,\"bonusAmount\":1,\"paidOn\":\"$today\",\"paymentMethod\":\"cash\",\"paymentReference\":null,\"note\":\"staging acceptance corrected\"},\"reason\":\"$payout_reason\"}"
  corrected_payout_id="$(json_value salaryPayout.salaryPayoutId)"
  request "verify salary correction projection" GET /v1/clinic/salary-payouts 200
  if array_item_field salaryPayouts salaryPayoutId "$payout_id" status >/dev/null; then fail "corrected salary payout remained in the active projection"; fi
  [[ "$(array_item_field salaryPayouts salaryPayoutId "$corrected_payout_id" status)" == "recorded" ]] || fail "replacement salary payout was not persisted"
  write "void corrected synthetic salary payout" POST "/v1/clinic/salary-payouts/$corrected_payout_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "create synthetic appointment" POST /v1/appointments 201 "{\"patientName\":\"DentMitra $run_id\",\"contactPhone\":null,\"doctorName\":\"DentMitra $run_id Doctor\",\"appointmentDate\":\"$today\",\"startMinute\":480,\"durationMinutes\":15,\"reason\":\"staging acceptance\"}"
  appointment_id="$(json_value appointment.appointmentId)"; appointment_version="$(json_value appointment.rowVersion)"
  write "reschedule synthetic appointment" PATCH "/v1/appointments/$appointment_id" 200 "{\"patientName\":\"DentMitra $run_id\",\"contactPhone\":null,\"doctorName\":\"DentMitra $run_id Doctor\",\"appointmentDate\":\"$today\",\"startMinute\":510,\"durationMinutes\":15,\"reason\":\"staging acceptance rescheduled\",\"expectedRowVersion\":$appointment_version}"
  appointment_version="$(json_value appointment.rowVersion)"
  write "reject stale appointment version" PATCH "/v1/appointments/$appointment_id" 409 "{\"patientName\":\"DentMitra stale $run_id\",\"contactPhone\":null,\"doctorName\":\"DentMitra $run_id Doctor\",\"appointmentDate\":\"$today\",\"startMinute\":540,\"durationMinutes\":15,\"reason\":\"stale acceptance write\",\"expectedRowVersion\":1}"
  assert_value error.code appointment_conflict
  write "cancel synthetic appointment" POST "/v1/appointments/$appointment_id/status" 200 "{\"status\":\"cancelled\",\"expectedRowVersion\":$appointment_version}"
  request "verify cancelled appointment persistence" GET "/v1/appointments?date=$today" 200
  [[ "$(array_item_field appointments appointmentId "$appointment_id" status)" == "cancelled" ]] || fail "cancelled appointment was not persisted"
  write "create synthetic calendar task" POST /v1/calendar-tasks 201 "{\"taskDate\":\"$today\",\"title\":\"DentMitra $run_id\",\"category\":\"admin\"}"
  task_id="$(json_value calendarTask.calendarTaskId)"; task_version="$(json_value calendarTask.rowVersion)"
  write "complete synthetic calendar task" PATCH "/v1/calendar-tasks/$task_id" 200 "{\"status\":\"completed\",\"expectedRowVersion\":$task_version}"
  task_version="$(json_value calendarTask.rowVersion)"
  write "reject stale calendar task version" PATCH "/v1/calendar-tasks/$task_id" 409 '{"status":"open","expectedRowVersion":1}'
  assert_value error.code calendar_task_conflict
  write "archive synthetic calendar task" POST "/v1/calendar-tasks/$task_id/archive" 200 "{\"expectedRowVersion\":$task_version}"
  write "create synthetic protocol" POST /v1/treatment-protocols 201 "{\"name\":\"DentMitra $run_id Protocol\",\"category\":\"acceptance\",\"description\":\"staging acceptance\",\"toothScope\":\"tooth\",\"recordsCanalMeasurements\":true,\"usesMobilityGrade\":false,\"active\":true,\"stages\":[{\"stageOrder\":1,\"stageName\":\"Acceptance stage\",\"price\":1,\"active\":true}]}"
  protocol_id="$(json_value treatmentProtocol.protocolId)"; protocol_version="$(json_value treatmentProtocol.rowVersion)"; protocol_stage_id="$(node - "$last_body" <<'NODE'
const d = JSON.parse(require("fs").readFileSync(process.argv[2], "utf8")); process.stdout.write(d.treatmentProtocol.stages[0].protocolStageId);
NODE
)"
  write "create synthetic patient and case" POST /v1/patient-intakes 201 "{\"fullName\":\"DentMitra $run_id Patient\",\"preferredLanguage\":\"en\",\"dateOfBirth\":null,\"ageYears\":30,\"sex\":\"not_recorded\",\"phone\":null,\"address\":null,\"emergencyContactName\":null,\"emergencyContactPhone\":null,\"registeredOn\":\"$today\",\"medicalProfile\":{\"conditionsSummary\":null,\"currentMedicationsSummary\":null,\"habitsSummary\":null,\"medicalNotes\":null,\"verifiedOn\":null},\"allergies\":[],\"complaintPlan\":{\"chiefComplaint\":\"DentMitra staging acceptance\",\"openedOn\":\"$today\",\"plans\":[{\"sourceProtocolId\":\"$protocol_id\",\"toothCode\":\"46\",\"treatmentArea\":null,\"stages\":[{\"sourceProtocolStageId\":\"$protocol_stage_id\",\"stageName\":\"Acceptance stage\",\"price\":1}]}]}}"
  patient_id="$(json_value patient.patientId)"; case_id="$(json_value patient.chiefComplaintId)"
  request "read persisted synthetic patient core" GET "/v1/patients/$patient_id/core" 200; assert_field patient.patientId
  patient_version="$(json_value patient.rowVersion)"; medical_version="$(json_value patient.medicalProfile.rowVersion)"
  write "update synthetic patient profile" PUT "/v1/patients/$patient_id/profile" 200 "{\"expectedPatientRowVersion\":$patient_version,\"expectedMedicalProfileRowVersion\":$medical_version,\"patient\":{\"fullName\":\"DentMitra $run_id Patient\",\"ageYears\":30,\"sex\":\"not_recorded\",\"phone\":null,\"address\":null,\"preferredLanguage\":\"ne\",\"emergencyContactName\":null,\"emergencyContactPhone\":null},\"medicalProfile\":{\"conditionsSummary\":null,\"currentMedicationsSummary\":null,\"habitsSummary\":null,\"medicalNotes\":null,\"verifiedOn\":null},\"allergies\":[]}"
  patient_version="$(json_value patient.rowVersion)"; medical_version="$(json_value patient.medicalProfile.rowVersion)"
  request "verify synthetic patient profile after fresh read" GET "/v1/patients/$patient_id/core" 200
  assert_value patient.preferredLanguage ne
  request "read persisted synthetic work-entry case" GET "/v1/chief-complaints/$case_id/work-entry" 200; assert_field case.rowVersion
  case_version="$(json_value case.rowVersion)"
  write "assign synthetic doctor to case" PUT "/v1/chief-complaints/$case_id/work-entry" 200 "{\"patientId\":\"$patient_id\",\"amendmentReason\":\"Staging acceptance clinician assignment\",\"expectedPatientRowVersion\":$patient_version,\"expectedMedicalProfileRowVersion\":$medical_version,\"expectedCaseRowVersion\":$case_version,\"patient\":{\"fullName\":\"DentMitra $run_id Patient\",\"ageYears\":30,\"sex\":\"not_recorded\",\"phone\":null,\"address\":null,\"emergencyContactName\":null,\"emergencyContactPhone\":null},\"medicalProfile\":{\"conditionsSummary\":null,\"currentMedicationsSummary\":null,\"habitsSummary\":null,\"medicalNotes\":null,\"verifiedOn\":null},\"allergies\":[],\"chiefComplaint\":\"DentMitra staging acceptance\",\"openedOn\":\"$today\",\"caseDoctorStaffIds\":[\"$staff_id\"]}"
  request "verify case clinician persistence" GET "/v1/chief-complaints/$case_id/work-entry" 200; assert_field case.caseDoctorStaffIds
  request "read persisted synthetic treatment plan" GET "/v1/patients/$patient_id/treatment-plans" 200; assert_field treatmentPlans
  patient_protocol_id="$(json_value treatmentPlans.0.protocols.0.patientProtocolId)"
  write "save synthetic periodontal chart" PUT "/v1/patients/$patient_id/periodontal-chart" 200 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"recordedOn\":\"$today\",\"teeth\":[{\"toothCode\":\"46\",\"probingDepths\":{\"db\":2,\"b\":2,\"mb\":2,\"dl\":2,\"l\":2,\"ml\":2},\"recession\":{\"db\":0,\"b\":0,\"mb\":0},\"bleedingOnProbing\":{\"db\":false,\"b\":false,\"mb\":false,\"dl\":false,\"l\":false,\"ml\":false},\"mobilityGrade\":0}]}"
  request "verify periodontal chart persistence" GET "/v1/patients/$patient_id/periodontal-chart" 200; assert_field chart.teeth
  write "save synthetic canal measurements" POST "/v1/patients/$patient_id/canal-measurements" 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"patientProtocolId\":\"$patient_protocol_id\",\"recordedOn\":\"$today\",\"recordedByStaffId\":\"$staff_id\",\"obturationMaterial\":\"Acceptance gutta-percha\",\"note\":\"staging acceptance\",\"records\":[{\"canalLabel\":\"MB\",\"workingLengthMm\":19.5,\"fileNumber\":\"25\",\"reference\":\"cusp\"}]}"
  canal_session_id="$(json_value session.canalMeasurementSessionId)"
  request "verify canal-measurement persistence" GET "/v1/patients/$patient_id/canal-measurements" 200
  [[ "$(array_item_field sessions canalMeasurementSessionId "$canal_session_id" chiefComplaintId)" == "$case_id" ]] || fail "canal measurement was not persisted for the case"

  write "create patient-media upload intent" POST /v1/patient-media/upload-intents 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"assetType\":\"xray\",\"xrayType\":\"IOPA\",\"toothCode\":\"46\",\"clinicalNote\":\"DentMitra staging acceptance\",\"capturedOn\":\"$today\",\"displayFilename\":\"$run_id-xray.png\",\"mimeType\":\"image/png\",\"byteSize\":$fixture_size,\"checksum\":\"$fixture_checksum\"}"
  media_id="$(json_value uploadIntent.media.mediaAssetId)"
  upload_file "upload private patient-media bytes" "/v1/patient-media/$media_id/content" "$fixture_file" image/png
  write "finalise private patient media" POST "/v1/patient-media/$media_id/finalise" 200 '{}'
  media_download="$scratch/patient-media-download.png"
  download_file "download private patient media" "/v1/patient-media/$media_id/view" "$media_download"
  [[ "$(sha256sum "$media_download" | awk '{print $1}')" == "$fixture_checksum" ]] || fail "downloaded patient media checksum did not match upload"
  request "verify patient-media active persistence" GET "/v1/patients/$patient_id/media?chiefComplaintId=$case_id" 200
  [[ "$(array_item_field media mediaAssetId "$media_id" status)" == "active" ]] || fail "active patient media was not persisted"
  write "withdraw private patient media" POST "/v1/patient-media/$media_id/withdraw" 204 '{"reason":"Staging acceptance cleanup"}'
  request "verify withdrawn patient media leaves active list" GET "/v1/patients/$patient_id/media?chiefComplaintId=$case_id" 200
  if array_item_field media mediaAssetId "$media_id" status >/dev/null; then fail "withdrawn patient media remained in the active media list"; fi

  write "create synthetic patient lab order" POST /v1/lab-orders 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"supplierId\":\"$supplier_id\",\"labWorkName\":\"DentMitra $run_id crown\",\"toothScope\":\"46\",\"shade\":\"A2\",\"requestedOn\":\"$today\",\"sentOn\":\"$today\",\"receivedOn\":null,\"fittedOn\":null,\"status\":\"sent\",\"note\":\"staging acceptance\"}"
  lab_order_id="$(json_value labOrder.labOrderId)"; lab_order_version="$(json_value labOrder.rowVersion)"
  request "verify lab order in patient view" GET "/v1/patients/$patient_id/lab-orders" 200
  [[ "$(array_item_field labOrders labOrderId "$lab_order_id" status)" == "sent" ]] || fail "sent lab order was not visible in patient view"
  write "receive synthetic lab order" PATCH "/v1/lab-orders/$lab_order_id" 200 "{\"status\":\"received\",\"receivedOn\":\"$today\",\"expectedRowVersion\":$lab_order_version}"
  lab_order_version="$(json_value labOrder.rowVersion)"
  write "fit synthetic lab order" PATCH "/v1/lab-orders/$lab_order_id" 200 "{\"status\":\"fitted\",\"receivedOn\":\"$today\",\"fittedOn\":\"$today\",\"expectedRowVersion\":$lab_order_version}"
  lab_order_version="$(json_value labOrder.rowVersion)"
  request "verify fitted lab order in Lab Tracker" GET /v1/lab-orders 200
  [[ "$(array_item_field labOrders labOrderId "$lab_order_id" status)" == "fitted" ]] || fail "fitted lab order was not visible in Lab Tracker"
  write "correct accidentally fitted lab order" PATCH "/v1/lab-orders/$lab_order_id" 200 "{\"status\":\"received\",\"receivedOn\":\"$today\",\"expectedRowVersion\":$lab_order_version}"
  lab_order_version="$(json_value labOrder.rowVersion)"
  request "verify corrected lab status in Lab Tracker" GET /v1/lab-orders 200
  [[ "$(array_item_field labOrders labOrderId "$lab_order_id" status)" == "received" ]] || fail "corrected lab status was not visible in Lab Tracker"
  write "fit corrected lab order again" PATCH "/v1/lab-orders/$lab_order_id" 200 "{\"status\":\"fitted\",\"receivedOn\":\"$today\",\"fittedOn\":\"$today\",\"expectedRowVersion\":$lab_order_version}"
  write "create lab-service supplier purchase" POST /v1/clinic/purchases 201 "{\"supplierId\":\"$supplier_id\",\"purchaseDate\":\"$today\",\"invoiceNumber\":\"$run_id-lab\",\"purchaseType\":\"lab_service\",\"lines\":[{\"productId\":null,\"itemName\":\"DentMitra acceptance lab crown\",\"quantity\":1,\"unit\":\"case\",\"rate\":1,\"note\":\"lab order $lab_order_id\"}],\"discountAmount\":0,\"note\":\"staging acceptance lab linkage\"}"
  lab_purchase_id="$(json_value purchase.purchaseId)"
  write "create lab-scoped supplier payment" POST /v1/clinic/supplier-payments 201 "{\"supplierId\":\"$supplier_id\",\"paymentDate\":\"$today\",\"amount\":1,\"paymentMethod\":\"cash\",\"paymentReference\":null,\"purchaseId\":\"$lab_purchase_id\",\"paymentScope\":\"lab\",\"note\":\"lab order $lab_order_id\"}"
  lab_supplier_payment_id="$(json_value supplierPayment.supplierPaymentId)"
  request "verify lab supplier statement synchronization" GET "/v1/clinic/suppliers/$supplier_id/statement" 200; assert_field statement
  request "verify lab payment in finance transactions" GET "/v1/clinic/transaction-record?from=$today&to=$today" 200
  [[ "$(array_item_field report.transactions transactionId "$lab_supplier_payment_id" kind)" == "supplier_payment" ]] || fail "lab supplier payment was not visible in finance transactions"
  write "void lab-scoped supplier payment" POST "/v1/clinic/supplier-payments/$lab_supplier_payment_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "void lab-service purchase" POST "/v1/clinic/purchases/$lab_purchase_id/void" 200 '{"reason":"Staging acceptance cleanup"}'
  write "finalise synthetic treatment stage" POST /v1/clinical-work/finalise 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"completedOn\":\"$today\",\"completedStages\":[{\"sourceProtocolId\":\"$protocol_id\",\"sourceProtocolStageId\":\"$protocol_stage_id\",\"toothCode\":\"46\",\"treatmentArea\":null,\"chargeAmount\":1}],\"extraWork\":[],\"doctorStaffIds\":[\"$staff_id\"]}"
  request "verify completion ledger persistence" GET "/v1/patients/$patient_id/ledger" 200
  assert_value ledger.summary.outstandingDue 1
  charge_id="$(array_item_field ledger.entries entryType charge patientLedgerEntryId)"; charge_version="$(array_item_field ledger.entries entryType charge rowVersion)"
  payment_payload="{\"patientId\":\"$patient_id\",\"paymentDate\":\"$today\",\"amount\":1,\"discountAmount\":0,\"paymentMethod\":\"cash\"}"
  payment_key="$(command_key patient-payment)"
  write_keyed "record synthetic patient payment" POST "/v1/patients/$patient_id/payments" 201 "$payment_payload" "$payment_key"
  payment_id="$(json_value payment.patientLedgerEntryId)"
  write_keyed "replay synthetic patient payment" POST "/v1/patients/$patient_id/payments" 201 "$payment_payload" "$payment_key"
  assert_value payment.patientLedgerEntryId "$payment_id"
  write_keyed "reject changed patient-payment idempotency replay" POST "/v1/patients/$patient_id/payments" 409 "{\"patientId\":\"$patient_id\",\"paymentDate\":\"$today\",\"amount\":2,\"discountAmount\":0,\"paymentMethod\":\"cash\"}" "$payment_key"
  assert_value error.code patient_conflict
  request "verify payment ledger persistence" GET "/v1/patients/$patient_id/ledger" 200
  assert_value ledger.summary.outstandingDue 0
  request "verify patient payment in finance transaction record" GET "/v1/clinic/transaction-record?from=$today&to=$today" 200
  [[ "$(array_item_field report.transactions transactionId "$payment_id" kind)" == "patient_payment" ]] || fail "patient payment was not visible in finance transaction record"
  write "reverse synthetic patient payment with reason" POST "/v1/patient-ledger/$payment_id/reverse" 201 "{\"reason\":\"Staging acceptance payment reversal\",\"expectedRowVersion\":1,\"entryDate\":\"$today\"}"
  reversal_id="$(json_value reversal.patientLedgerEntryId)"
  request "verify payment reversal persistence" GET "/v1/patients/$patient_id/ledger" 200
  assert_value ledger.summary.outstandingDue 1
  [[ "$(array_item_field ledger.entries patientLedgerEntryId "$reversal_id" correctionReason)" == "Staging acceptance payment reversal" ]] || fail "payment reversal reason was not persisted"
  write "record replacement patient payment" POST "/v1/patients/$patient_id/payments" 201 "$payment_payload"
  replacement_payment_id="$(json_value payment.patientLedgerEntryId)"
  write "correct synthetic treatment charge with reason" POST "/v1/patient-ledger/$charge_id/correct" 201 "{\"reason\":\"Staging acceptance charge correction\",\"expectedRowVersion\":$charge_version,\"amount\":1,\"entryDate\":\"$today\"}"
  correction_id="$(json_value correction.patientLedgerEntryId)"
  request "verify charge correction persistence" GET "/v1/patients/$patient_id/ledger" 200
  assert_value ledger.summary.outstandingDue 1
  [[ "$(array_item_field ledger.entries patientLedgerEntryId "$correction_id" correctionReason)" == "Staging acceptance charge correction" ]] || fail "charge correction reason was not persisted"
  write "settle corrected patient balance" POST "/v1/patients/$patient_id/payments" 201 "$payment_payload"
  final_payment_id="$(json_value payment.patientLedgerEntryId)"
  request "verify corrected patient balance persists after fresh read" GET "/v1/patients/$patient_id/ledger" 200
  assert_value ledger.summary.outstandingDue 0
  request "verify treatment progress projection" GET /v1/treatment-progress 200; assert_field patients
  write "create synthetic patient note" POST /v1/patient-notes 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"noteType\":\"visit\",\"noteDate\":\"$today\",\"body\":\"DentMitra staging acceptance note\"}"
  request "verify patient notes persistence" GET "/v1/patients/$patient_id/notes" 200; assert_field notes
  write "create synthetic prescription" POST /v1/prescriptions 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"prescribedOn\":\"$today\",\"prescribingStaffId\":\"$staff_id\",\"note\":\"staging acceptance\",\"items\":[{\"medicineName\":\"Acceptance medicine\",\"dose\":null,\"frequency\":null,\"duration\":null,\"instructions\":\"Acceptance only\"}]}"
  request "verify prescriptions persistence" GET "/v1/patients/$patient_id/prescriptions" 200; assert_field prescriptions
  write "create synthetic follow-up" POST /v1/follow-ups 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"dueOn\":\"$today\",\"dueTime\":null,\"reason\":\"DentMitra staging acceptance\",\"requestedByStaffId\":\"$staff_id\"}"
  follow_up_id="$(json_value followUp.followUpId)"
  request "verify follow-up worklist persistence" GET "/v1/follow-ups?date=$today" 200
  follow_up_version="$(array_item_field followUps followUpId "$follow_up_id" rowVersion)"
  write "update synthetic follow-up through base route" PATCH "/v1/follow-ups/$follow_up_id" 200 "{\"dueOn\":\"$today\",\"dueTime\":\"10:00\",\"reason\":\"DentMitra staging acceptance updated\",\"expectedRowVersion\":$follow_up_version}"
  follow_up_version=$((follow_up_version + 1))
  request "verify base follow-up update persistence" GET "/v1/patients/$patient_id/follow-ups" 200
  [[ "$(array_item_field followUps followUpId "$follow_up_id" reason)" == "DentMitra staging acceptance updated" ]] || fail "base follow-up update was not persisted"
  write "record follow-up called event" POST "/v1/follow-ups/$follow_up_id/contact-events" 201 "{\"eventType\":\"called\",\"note\":\"Staging acceptance call\",\"expectedRowVersion\":$follow_up_version}"
  write "record follow-up no-answer event" POST "/v1/follow-ups/$follow_up_id/contact-events" 201 "{\"eventType\":\"no_answer\",\"note\":\"Staging acceptance no answer\",\"expectedRowVersion\":$follow_up_version}"
  tomorrow="$(date -u -d '+1 day' +%F)"
  write "reschedule synthetic follow-up" PATCH "/v1/follow-ups/$follow_up_id/schedule" 200 "{\"dueOn\":\"$tomorrow\",\"dueTime\":\"09:30\",\"reason\":\"DentMitra staging acceptance rescheduled\",\"expectedRowVersion\":$follow_up_version}"
  follow_up_version=$((follow_up_version + 1))
  write "mark synthetic follow-up caught" POST "/v1/follow-ups/$follow_up_id/caught" 200 "{\"expectedRowVersion\":$follow_up_version}"
  request "verify caught follow-up in patient history" GET "/v1/patients/$patient_id/follow-ups" 200
  [[ "$(array_item_field followUps followUpId "$follow_up_id" status)" == "caught" ]] || fail "caught follow-up was not persisted in patient history"
  write "create cancellable synthetic follow-up" POST /v1/follow-ups 201 "{\"patientId\":\"$patient_id\",\"chiefComplaintId\":\"$case_id\",\"dueOn\":\"$tomorrow\",\"dueTime\":null,\"reason\":\"DentMitra staging acceptance cancellation\",\"requestedByStaffId\":\"$staff_id\"}"
  cancelled_follow_up_id="$(json_value followUp.followUpId)"
  write "cancel synthetic follow-up" POST "/v1/follow-ups/$cancelled_follow_up_id/cancel" 200 '{"reason":"Staging acceptance cleanup","expectedRowVersion":1}'
  request "verify cancelled follow-up persistence" GET "/v1/patients/$patient_id/follow-ups" 200
  [[ "$(array_item_field followUps followUpId "$cancelled_follow_up_id" status)" == "cancelled" ]] || fail "cancelled follow-up was not persisted"
  request "verify patient timeline synchronization" GET "/v1/patients/$patient_id/timeline" 200; assert_field timeline
  write "save synthetic odontogram" PUT "/v1/patients/$patient_id/odontogram" 200 "{\"recordedOn\":\"$today\",\"marks\":[{\"toothCode\":\"46\",\"slot\":\"structure\",\"value\":\"filled\"}],\"removedMarks\":[]}"
  request "verify odontogram persistence" GET "/v1/patients/$patient_id/odontogram" 200; assert_field marks
  write "deactivate synthetic treatment protocol" PUT "/v1/treatment-protocols/$protocol_id" 200 "{\"name\":\"DentMitra $run_id Protocol\",\"category\":\"acceptance\",\"description\":\"staging acceptance\",\"toothScope\":\"tooth\",\"recordsCanalMeasurements\":true,\"usesMobilityGrade\":false,\"active\":false,\"rowVersion\":$protocol_version,\"stages\":[{\"protocolStageId\":\"$protocol_stage_id\",\"stageOrder\":1,\"stageName\":\"Acceptance stage\",\"price\":1,\"active\":false}]}"
  request "verify historical patient plan survives template deactivation" GET "/v1/patients/$patient_id/treatment-plans" 200
  [[ "$(json_value treatmentPlans.0.protocols.0.patientProtocolId)" == "$patient_protocol_id" ]] || fail "historical patient plan changed after protocol deactivation"
  write "deactivate synthetic product" PATCH "/v1/clinic/products/$product_id" 200 "{\"name\":\"DentMitra $run_id Product\",\"category\":\"consumable\",\"unit\":\"piece\",\"note\":\"staging acceptance\",\"active\":false,\"expectedRowVersion\":$product_version}"
  product_version="$(json_value product.rowVersion)"
  write "reject stale synthetic product update" PATCH "/v1/clinic/products/$product_id" 409 "{\"name\":\"DentMitra $run_id stale\",\"category\":\"consumable\",\"unit\":\"piece\",\"note\":null,\"active\":false,\"expectedRowVersion\":1}"
  assert_value error.code product_conflict
  write "deactivate synthetic supplier" PATCH "/v1/clinic/suppliers/$supplier_id" 200 "{\"name\":\"DentMitra $run_id Supplier\",\"supplierType\":\"both\",\"contactPerson\":null,\"phone\":null,\"email\":null,\"address\":null,\"openingBalanceAmount\":0,\"openingBalanceAsOf\":\"$today\",\"active\":false,\"expectedRowVersion\":$supplier_version}"
  write "deactivate synthetic doctor" PATCH "/v1/clinic/staff/$staff_id" 200 "{\"fullName\":\"DentMitra $run_id Doctor\",\"staffType\":\"doctor\",\"jobTitle\":\"Acceptance doctor\",\"phone\":null,\"email\":null,\"joinedOn\":\"$today\",\"baseSalaryAmount\":1000,\"status\":\"inactive\",\"expectedRowVersion\":$staff_version}"
  request "verify synthetic doctor deactivation persistence" GET "/v1/clinic/staff/$staff_id" 200; assert_value staff.status inactive
  echo "NOTICE: created append-only synthetic clinical records for $run_id (patient=$patient_id, case=$case_id, lab order=$lab_order_id, work completion, corrected ledger, note, prescription, follow-ups, periodontal, canal, odontogram, withdrawn media). Master synthetic staff/product/supplier/protocol records and the synthetic clinic login were deactivated; the disposable Firebase identity was deleted."
fi

echo "$target curl acceptance passed: $pass_count requests in $mode mode. Tokens, passwords, and sensitive headers were not printed."
