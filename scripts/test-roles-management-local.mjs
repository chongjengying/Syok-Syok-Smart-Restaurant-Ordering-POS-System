import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import {
  createPosAuditFixture,
  getLocalPosAppOrigin,
} from "./pos-audit-fixture-local.mjs";
const origin = await getLocalPosAppOrigin();
const f = await createPosAuditFixture();
let browser, testUser, extraBranch;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto(origin + "/admin");
  await page.locator("#current-email").fill(f.email);
  await page.locator("#current-password").fill(f.password);
  await page
    .getByRole("button", { name: /sign in/i })
    .last()
    .click();
  await page.locator(".admin-shell").waitFor();
  await page.goto(origin + "/admin#admin/roles");
  await expect(
    page.getByRole("heading", { name: "Role Directory", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New Role", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Role Name", { exact: true }).fill("1");
  await dialog
    .getByRole("button", { name: "Create Role", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("Role name must");
  const name = "QA_ROLE_" + f.suffix;
  await dialog.getByLabel("Role Name", { exact: true }).fill(name);
  await dialog
    .getByLabel("Description", { exact: true })
    .fill("Local RBAC test role");
  await dialog
    .getByRole("button", { name: "Create Role", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const [role] = await f.service(
    "/rest/v1/roles?company_id=eq." +
      f.company.id +
      "&name=eq." +
      name +
      "&select=id",
  );
  assert.ok(role);
  await expect(
    page.getByRole("combobox", { name: "Role", exact: true }),
  ).toHaveValue(role.id);
  await page.getByRole("button", { name: "New Role", exact: true }).click();
  await dialog.getByLabel("Role Name", { exact: true }).fill(name);
  await dialog
    .getByRole("button", { name: "Create Role", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Create Role", exact: true }),
  ).toBeEnabled();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  await page
    .getByRole("button", { name: "Select all permissions", exact: true })
    .click();
  const individual = page
    .locator("input[type=checkbox]")
    .filter({ visible: true });
  assert.ok((await individual.count()) > 0);
  await page
    .getByRole("button", { name: "Deselect all permissions", exact: true })
    .click();
  assert.equal(
    await page
      .locator("input[type=checkbox]:checked:not([aria-label])")
      .count(),
    0,
  );
  await page.getByRole("checkbox", { name: /^product.view\b/ }).check();
  const group = page.getByRole("checkbox", {
    name: "Select all product permissions",
    exact: true,
  });
  if (await group.count())
    assert.equal(await group.evaluate((node) => node.indeterminate), true);
  let writes = 0;
  await page.route("**/rest/v1/rpc/set_role_permissions_checked", async (route) => {
    writes++;
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  await page
    .getByRole("button", { name: "Save Permissions", exact: true })
    .dblclick();
  await expect(page.getByRole("status")).toContainText("Permissions updated.");
  assert.equal(writes, 1);
  await page.unroute("**/rest/v1/rpc/set_role_permissions_checked");
  await page.reload();
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption(role.id);
  await expect(
    page.getByRole("checkbox", { name: /^product.view\b/ }),
  ).toBeChecked();
  const before = await f.service(
    "/rest/v1/role_permissions?role_id=eq." +
      role.id +
      "&select=permissions(code)",
  );
  assert.deepEqual(
    before.map((row) => row.permissions.code),
    ["product.view"],
  );
  await page.getByRole("checkbox", { name: /^order.create\b/ }).check();
  await page.route("**/rest/v1/rpc/set_role_permissions_checked", (route) =>
    route.abort("failed"),
  );
  await page
    .getByRole("button", { name: "Save Permissions", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: /^order.create\b/ }),
  ).toBeChecked();
  assert.deepEqual(
    await f.service(
      "/rest/v1/role_permissions?role_id=eq." +
        role.id +
        "&select=permissions(code)",
    ),
    before,
  );
  await page.unroute("**/rest/v1/rpc/set_role_permissions_checked");
  await page
    .getByRole("button", { name: "Save Permissions", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Permissions updated.");
  await page.getByRole("checkbox", {name:/^product.view\b/}).uncheck();
  await f.rpc("set_role_permissions", {p_role_id:role.id,p_permission_codes:["product.view"]});
  await page.getByRole("button",{name:"Save Permissions",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("Permissions changed in another session");
  await expect(page.getByRole("checkbox", {name:/^product.view\b/})).not.toBeChecked();
  await page.getByRole("button",{name:"Reload permissions"}).click();
  await expect(page.getByRole("checkbox", {name:/^product.view\b/})).toBeChecked();
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption({ label: "ADMIN" });
  for (const code of [
    "role.edit",
    "user.assign_role",
    "settings.view",
    "settings.manage",
  ]) {
    await expect(
      page.getByRole("checkbox", {
        name: new RegExp("^" + code.replaceAll(".", "\\.") + "\\b"),
      }),
    ).toBeDisabled();
  }
  await page
    .getByRole("button", { name: "Deselect all permissions", exact: true })
    .click();
  assert.equal(
    await page
      .locator("input[type=checkbox]:checked:not([aria-label])")
      .count(),
    4,
  );
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption(role.id);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Roles & Permissions", exact: true }),
  ).toBeVisible();
  console.log(
    "VERIFIED PASS: role creation, selection, bulk selection, persistence, duplicate-submit guard, failed-save recovery, protected ADMIN controls and mobile layout",
  );
  const [cashierRole] = await f.service(
    "/rest/v1/roles?company_id=eq." +
      f.company.id +
      "&name=eq.CASHIER&select=id",
  );
  const email = "cashier-rbac-" + f.suffix + "@example.invalid";
  const password = crypto.randomUUID() + crypto.randomUUID();
  f.secrets.push(password);
  testUser = await f.service("/auth/v1/admin/users", "POST", {
    email,
    password,
    email_confirm: true,
  });
  await f.service("/rest/v1/profiles?id=eq." + testUser.id, "PATCH", {
    name: "Local RBAC cashier",
    company_id: f.company.id,
    branch_id: f.branch.id,
    default_branch_id: f.branch.id,
    role_id: cashierRole.id,
    role_name: "CASHIER",
    status: "ACTIVE",
  });
  const cashierContext = await browser.newContext();
  const cashierPage = await cashierContext.newPage();
  await cashierPage.goto(origin + "/admin#admin/roles");
  await cashierPage.locator("#current-email").fill(email);
  await cashierPage.locator("#current-password").fill(password);
  await cashierPage
    .getByRole("button", { name: /sign in/i })
    .last()
    .click();
  await expect(
    cashierPage
      .getByRole("status")
      .filter({ hasText: /session expired|ended|denied/i }),
  ).toContainText(/session expired|ended|denied/i);
  await expect(
    cashierPage.getByRole("heading", { name: "Role Directory", exact: true }),
  ).toHaveCount(0);
  await cashierPage.reload();
  await expect(
    cashierPage.getByRole("heading", { name: "Role Directory", exact: true }),
  ).toHaveCount(0);
  const auth = await f.request("/auth/v1/token?grant_type=password", {
    token: f.local.ANON_KEY,
    method: "POST",
    body: { email, password },
  });
  f.secrets.push(auth.access_token, auth.refresh_token);
  const denied = await fetch(
    f.local.API_URL + "/rest/v1/rpc/set_role_permissions",
    {
      method: "POST",
      headers: {
        apikey: f.local.ANON_KEY,
        Authorization: "Bearer " + auth.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_role_id: cashierRole.id,
        p_permission_codes: ["role.edit", "user.assign_role"],
      }),
    },
  );
  assert.equal(denied.status, 403);
  console.log(
    "VERIFIED PASS: cashier direct Admin roles URL and refresh do not expose role editor; permission escalation RPC returns HTTP 403",
  );

  const [adminRole] = await f.service(
    "/rest/v1/roles?company_id=eq." + f.company.id + "&name=eq.ADMIN&select=id",
  );
  const original = await f.service(
    "/rest/v1/role_permissions?role_id=eq." +
      adminRole.id +
      "&select=permissions(code)",
  );
  const codes = original.map((row) => row.permissions.code);
  await page.goto(origin + "/admin#admin/roles");
  await expect(
    page.getByRole("heading", { name: "Role Directory", exact: true }),
  ).toBeVisible();
  await f.rpc("set_role_permissions", {
    p_role_id: adminRole.id,
    p_permission_codes: codes.filter((code) => code !== "role.view"),
  });
  const revoked = await fetch(
    f.local.API_URL + "/rest/v1/rpc/list_admin_roles_with_counts",
    {
      method: "POST",
      headers: {
        apikey: f.local.ANON_KEY,
        Authorization: "Bearer " + f.adminToken,
        "Content-Type": "application/json",
      },
      body: "{}",
    },
  );
  assert.equal(revoked.status, 400);
  assert.equal((await revoked.json()).message, "INSUFFICIENT_PERMISSION");
  await expect(
    page.getByRole("heading", { name: "Role Directory", exact: true }),
  ).toHaveCount(0, { timeout: 35000 });
  await f.admin("/rest/v1/rpc/set_role_permissions_checked", "POST", {
    p_role_id: adminRole.id,
    p_permission_codes: codes,
    p_expected_permission_codes: codes.filter((code) => code !== "role.view"),
  });
  console.log(
    "VERIFIED PASS: live permission removal immediately denies the same JWT at the backend and removes the role editor within the existing 30-second refresh policy",
  );
  const [branchB] = await f.service("/rest/v1/branches", "POST", {
    company_id: f.company.id,
    code: "RBACB_" + f.suffix,
    name: "Unauthorized branch",
  });
  extraBranch = branchB;
  const [managerRole] = await f.service(
    "/rest/v1/roles?company_id=eq." +
      f.company.id +
      "&name=eq.MANAGER&select=id",
  );
  await f.service("/rest/v1/profiles?id=eq." + testUser.id, "PATCH", {
    role_id: managerRole.id,
    role_name: "MANAGER",
  });
  const scoped = await f.request("/rest/v1/rpc/can_access_branch", {
    token: auth.access_token,
    method: "POST",
    body: { p_branch_id: branchB.id },
  });
  assert.equal(scoped, false);
  const hidden = await f.request("/rest/v1/branches?id=eq." + branchB.id, {
    token: auth.access_token,
  });
  assert.equal(hidden.length, 0);
  console.log(
    "VERIFIED PASS: Manager cannot access another branch through RPC or direct table reads",
  );
  await cashierContext.close();
} finally {
  await browser?.close();
  if (extraBranch)
    await f.service("/rest/v1/branches?id=eq." + extraBranch.id, "PATCH", {
      status: "INACTIVE",
    });
  if (testUser)
    await f.service("/rest/v1/profiles?id=eq." + testUser.id, "PATCH", {
      status: "INACTIVE",
    });
  await f.cleanup();
}
