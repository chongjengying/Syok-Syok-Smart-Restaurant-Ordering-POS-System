import assert from "node:assert/strict";
import { createPosAuditFixture } from "./pos-audit-fixture-local.mjs";
const f = await createPosAuditFixture();
let extraBranch;
try {
  const auth = await f.request("/auth/v1/signup", {
    token: f.local.ANON_KEY,
    method: "POST",
    body: {},
  });
  f.secrets.push(auth.access_token, auth.refresh_token);
  const device = crypto.randomUUID() + crypto.randomUUID();
  const bound = await f.request("/rest/v1/rpc/activate_terminal_with_code", {
    token: auth.access_token,
    method: "POST",
    body: {
      p_code: f.activation.code,
      p_device_identifier: device,
      p_device_name: "Local staff security QA",
    },
  });
  f.secrets.push(bound.terminalCredential);
  const pos = (path, body) =>
    f.request(path, {
      token: auth.access_token,
      proof: bound.terminalCredential,
      method: "POST",
      body,
    });
  const attempt = async (path, body, method = "POST") => {
    const response = await fetch(f.local.API_URL + path, {
      method,
      headers: {
        apikey: f.local.ANON_KEY,
        Authorization: "Bearer " + auth.access_token,
        "Content-Type": "application/json",
        "x-pos-device-credential": bound.terminalCredential,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(
      response.status >= 400 && response.status < 500,
      "Protected request must be denied",
    );
  };
  await pos("/rest/v1/rpc/resolve_authenticated_terminal", {
    p_device_identifier: device,
  });
  const cashier = f.staff.CASHIER;
  await pos("/functions/v1/staff-pin-session", {
    staffId: cashier.id,
    pin: cashier.temporaryPin,
  });
  await pos("/rest/v1/rpc/set_authenticated_terminal_staff_pin", {
    p_staff_id: cashier.id,
    p_pin: cashier.pin,
  });
  await pos("/functions/v1/staff-pin-session", {
    staffId: cashier.id,
    pin: cashier.pin,
  });
  assert.equal(
    await pos("/rest/v1/rpc/has_pos_permission", { p_permission: "user.edit" }),
    false,
  );
  await attempt("/functions/v1/admin-users", undefined, "GET");
  await attempt("/functions/v1/admin-users", {
    name: "Escalation attempt",
    staffCode: "ESCALATE",
    role: "ADMIN",
    branchId: f.branch.id,
  });
  await attempt("/rest/v1/rpc/admin_update_staff_record", {
    p_staff_id: cashier.id,
    p_name: cashier.name,
    p_role: "ADMIN",
    p_branch_id: f.branch.id,
    p_active: true,
    p_additional_branch_ids: [],
  });
  await attempt("/rest/v1/rpc/set_admin_staff_permissions", {
    p_staff_id: cashier.id,
    p_permission_codes: ["user.edit", "user.assign_role"],
  });
  console.log(
    "VERIFIED PASS: authenticated cashier cannot create administrators, change roles, override permissions or read staff administration",
  );
  const [branch] = await f.service("/rest/v1/branches", "POST", {
    company_id: f.company.id,
    code: "ISOLATE_" + f.suffix,
    name: "Isolated QA branch",
  });
  extraBranch = branch;
  assert.equal(
    await pos("/rest/v1/rpc/can_access_branch", { p_branch_id: branch.id }),
    false,
  );
  const rows = await f.request("/rest/v1/branches?id=eq." + branch.id, {
    token: auth.access_token,
    proof: bound.terminalCredential,
  });
  assert.equal(rows.length, 0);
  console.log(
    "VERIFIED PASS: authenticated Branch A cashier cannot read Branch B",
  );
  await f.rpc("admin_update_staff_record", {
    p_staff_id: cashier.id,
    p_name: cashier.name,
    p_role: "CASHIER",
    p_branch_id: f.branch.id,
    p_active: false,
    p_additional_branch_ids: [],
  });
  assert.equal(
    await pos("/rest/v1/rpc/has_pos_permission", {
      p_permission: "order.create",
    }),
    false,
  );
  await attempt("/functions/v1/admin-users", undefined, "GET");
  await attempt("/functions/v1/staff-pin-session", {
    staffId: cashier.id,
    pin: cashier.pin,
  });
  const sessions = await f.service(
    "/rest/v1/terminal_staff_sessions?staff_record_id=eq." +
      cashier.id +
      "&status=in.(ACTIVE,LOCKED)&select=id",
  );
  assert.equal(sessions.length, 0);
  const audit = await f.service(
    "/rest/v1/audit_logs?entity_id=eq." + cashier.id + "&select=action",
  );
  assert.ok(audit.some((row) => row.action === "STAFF_DEACTIVATED"));
  console.log(
    "VERIFIED PASS: deactivation ends terminal sessions, denies re-login and subsequent protected requests, and records audit event",
  );
  await f.service("/rest/v1/branches?id=eq." + branch.id, "PATCH", {
    status: "INACTIVE",
  });
} finally {
  if (extraBranch)
    await f.service("/rest/v1/branches?id=eq." + extraBranch.id, "PATCH", {
      status: "INACTIVE",
    });
  await f.cleanup();
}
