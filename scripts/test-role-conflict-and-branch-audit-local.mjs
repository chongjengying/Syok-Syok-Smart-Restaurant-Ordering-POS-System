import assert from "node:assert/strict";
import { createPosAuditFixture } from "./pos-audit-fixture-local.mjs";
const f = await createPosAuditFixture();
let branch;
try {
  const role = await f.rpc("create_admin_role", {
    p_name: "AUDIT_" + f.suffix,
    p_description: "Local access test",
  });
  const write = async (codes) => {
    const response = await fetch(
      f.local.API_URL + "/rest/v1/rpc/set_role_permissions_checked",
      {
        method: "POST",
        headers: {
          apikey: f.local.ANON_KEY,
          Authorization: "Bearer " + f.adminToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_role_id: role.id,
          p_permission_codes: codes,
          p_expected_permission_codes: [],
        }),
      },
    );
    return { status: response.status, body: await response.json() };
  };
  const results = await Promise.all([
    write(["product.view"]),
    write(["order.view"]),
  ]);
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(
    results.filter(
      (result) => result.body.message === "ROLE_PERMISSIONS_CHANGED",
    ).length,
    1,
  );
  const events = await f.service(
    "/rest/v1/audit_logs?entity_id=eq." +
      role.id +
      "&action=eq.PERMISSION_CHANGED&select=id",
  );
  assert.equal(events.length, 1);
  console.log(
    "VERIFIED PASS: competing role updates produce one commit, one conflict, and one audit event",
  );
  [branch] = await f.service("/rest/v1/branches", "POST", {
    company_id: f.company.id,
    code: "AUD_" + f.suffix,
    name: "Local audit outlet",
  });
  const staff = f.staff.CASHIER;
  const update = (additional) =>
    f.rpc("admin_update_staff_record", {
      p_staff_id: staff.id,
      p_name: staff.name,
      p_role: "CASHIER",
      p_branch_id: f.branch.id,
      p_active: true,
      p_additional_branch_ids: additional,
    });
  await update([branch.id]);
  await update([]);
  const logs = await f.service(
    "/rest/v1/audit_logs?entity_id=eq." +
      staff.id +
      "&action=eq.STAFF_UPDATED&select=actor_id,company_id,old_value,new_value",
  );
  assert.equal(logs.length, 2);
  assert.ok(
    logs.every(
      (log) =>
        log.actor_id === f.adminAuthId && log.company_id === f.company.id,
    ),
  );
  assert.ok(
    logs.some((log) =>
      log.new_value.branchAssignments.some(
        (a) => a.branchId === branch.id && a.status === "ACTIVE",
      ),
    ),
  );
  assert.ok(
    logs.some(
      (log) =>
        log.old_value.branchAssignments.some(
          (a) => a.branchId === branch.id && a.status === "ACTIVE",
        ) &&
        log.new_value.branchAssignments.some(
          (a) => a.branchId === branch.id && a.removedAt,
        ),
    ),
  );
  console.log(
    "VERIFIED PASS: branch additions and removals retain actor, tenant, before and after audit details",
  );
} finally {
  if (branch)
    await f.service("/rest/v1/branches?id=eq." + branch.id, "PATCH", {
      status: "INACTIVE",
    });
  await f.cleanup();
}
