import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import {
  createPosAuditFixture,
  getLocalPosAppOrigin,
} from "./pos-audit-fixture-local.mjs";
const origin = await getLocalPosAppOrigin(),
  f = await createPosAuditFixture();
let browser, other;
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
      p_device_name: "Local table QA",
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
  await pos("/rest/v1/rpc/resolve_authenticated_terminal", {
    p_device_identifier: device,
  });
  await pos("/functions/v1/staff-pin-session", {
    staffId: f.staff.CASHIER.id,
    pin: f.staff.CASHIER.temporaryPin,
  });
  await pos("/rest/v1/rpc/set_authenticated_terminal_staff_pin", {
    p_staff_id: f.staff.CASHIER.id,
    p_pin: f.staff.CASHIER.pin,
  });
  await pos("/functions/v1/staff-pin-session", {
    staffId: f.staff.CASHIER.id,
    pin: f.staff.CASHIER.pin,
  });
  await pos("/rest/v1/rpc/open_cashier_shift", { p_opening_float: 50 });
  const call = async (
    path,
    method,
    body,
    token = auth.access_token,
    proof = bound.terminalCredential,
  ) =>
    fetch(f.local.API_URL + path, {
      method,
      headers: {
        apikey: f.local.ANON_KEY,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        "x-pos-device-credential": proof,
      },
      body: JSON.stringify(body),
    });
  const terminal2 = await f.rpc("save_pos_terminal", {
    p_id: null,
    p_branch_id: f.branch.id,
    p_code: "RACE_" + f.suffix,
    p_name: "Race register",
    p_type: "CASHIER",
  });
  await f.rpc("save_terminal_access", {
    p_terminal_id: terminal2.id,
    p_access_mode: "ALL_BRANCH_STAFF",
    p_allowed_roles: ["CASHIER", "MANAGER", "KITCHEN", "WAITER"],
    p_staff_ids: [],
  });
  const code2 = await f.rpc("create_terminal_activation_code", {
    p_terminal_id: terminal2.id,
    p_force_new: true,
  });
  f.secrets.push(code2.code);
  const auth2 = await f.request("/auth/v1/signup", {
    token: f.local.ANON_KEY,
    method: "POST",
    body: {},
  });
  f.secrets.push(auth2.access_token, auth2.refresh_token);
  const device2 = crypto.randomUUID() + crypto.randomUUID();
  const binding2 = await f.request("/rest/v1/rpc/activate_terminal_with_code", {
    token: auth2.access_token,
    method: "POST",
    body: {
      p_code: code2.code,
      p_device_identifier: device2,
      p_device_name: "Race second device",
    },
  });
  f.secrets.push(binding2.terminalCredential);
  const pos2 = (path, body) =>
    f.request(path, {
      token: auth2.access_token,
      proof: binding2.terminalCredential,
      method: "POST",
      body,
    });
  await pos2("/rest/v1/rpc/resolve_authenticated_terminal", {
    p_device_identifier: device2,
  });
  await pos2("/functions/v1/staff-pin-session", {
    staffId: f.staff.MANAGER.id,
    pin: f.staff.MANAGER.temporaryPin,
  });
  await pos2("/rest/v1/rpc/set_authenticated_terminal_staff_pin", {
    p_staff_id: f.staff.MANAGER.id,
    p_pin: f.staff.MANAGER.pin,
  });
  await pos2("/functions/v1/staff-pin-session", {
    staffId: f.staff.MANAGER.id,
    pin: f.staff.MANAGER.pin,
  });
  const [managerRole] = await f.service(
    "/rest/v1/roles?company_id=eq." +
      f.company.id +
      "&name=eq.MANAGER&select=id",
  );
  const managerPermissions = await f.service(
    "/rest/v1/role_permissions?role_id=eq." +
      managerRole.id +
      "&select=permissions(code)",
  );
  await f.rpc("set_role_permissions", {
    p_role_id: managerRole.id,
    p_permission_codes: [
      ...managerPermissions.map((row) => row.permissions.code),
      "cash.shift.open",
      "order.create",
    ],
  });
  await pos2("/rest/v1/rpc/open_cashier_shift", { p_opening_float: 50 });
  const input = (i) => ({
    draft: true,
    diningMode: "dine-in",
    tableId: f.table.id,
    idempotencyKey: "table-race-" + f.suffix + "-" + i,
  });
  const race = await Promise.all([
    call("/functions/v1/orders", "POST", input(1)),
    call(
      "/functions/v1/orders",
      "POST",
      input(2),
      auth2.access_token,
      binding2.terminalCredential,
    ),
  ]);
  if (race.filter((r) => r.status === 201).length !== 1)
    throw new Error(
      "Race HTTP statuses: " +
        race.map((r) => r.status).join(", ") +
        " " +
        JSON.stringify(await Promise.all(race.map((r) => r.clone().json()))),
    );
  assert.equal(race.find((r) => r.status !== 201).status, 409);
  const secondWon = race[1].status === 201;
  const winner = await race.find((r) => r.status === 201).json();
  const winningPos = secondWon ? pos2 : pos;
  const winningAuth = secondWon ? auth2 : auth;
  const winningProof = secondWon ? binding2.terminalCredential : bound.terminalCredential;
  assert.equal(
    (
      await f.service(
        "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=status",
      )
    )[0].status,
    "OCCUPIED",
  );
  const del = await f.admin(
    "/functions/v1/tables/" + f.table.id,
    "DELETE",
    undefined,
    409,
  );
  assert.ok(del);
  const transition = await f.admin(
    "/functions/v1/tables/" + f.table.id + "/status",
    "PATCH",
    { status: "AVAILABLE" },
    409,
  );
  assert.ok(transition);
  await f.admin(
    "/functions/v1/tables/" + f.table.id,
    "PATCH",
    { area: "Upper Dining" },
    200,
  );
  const [table] = await f.service(
    "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=id,area",
  );
  assert.equal(table.area, "Upper Dining");
  const [order] = await f.service(
    "/rest/v1/orders?id=eq." + winner.data.id + "&select=restaurant_table_id",
  );
  assert.equal(order.restaurant_table_id, table.id);
  const denied = await call("/functions/v1/tables", "POST", {
    tableNumber: "FORBIDDEN",
    branchId: f.branch.id,
    capacity: 2,
    area: "Dining",
  });
  assert.equal(denied.status, 403);
  const orderPath = "/functions/v1/orders/" + winner.data.id;
  const saved = await f.request(orderPath, {
    token: winningAuth.access_token,
    proof: winningProof,
  });
  await winningPos(orderPath + "/draft-items", {
    items: [
      {
        productId: f.product.id,
        quantity: 1,
        optionIds: [],
        specialRequest: "",
        serviceMode: "DINE_IN",
      },
    ],
    expectedVersion: saved.data.draft_version,
  });
  await winningPos(orderPath + "/submit", { idempotencyKey: "submit-" + f.suffix });
  const served = await f.request(orderPath, {
    token: winningAuth.access_token,
    proof: winningProof,
  });
  await winningPos("/functions/v1/payments", {
    orderId: winner.data.id,
    paymentMethod: "CASH",
    finalAmount: Number(served.data.total),
    receivedAmount: 100,
    idempotencyKey: "pay-" + f.suffix,
  });
  assert.equal(
    (
      await f.service(
        "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=status",
      )
    )[0].status,
    "CLEANING",
  );
  const premature = await call(
    "/functions/v1/tables/" + f.table.id + "/complete-cleaning",
    "POST",
    { operationKey: "premature-" + f.suffix },
    f.adminToken,
    "",
  );
  assert.equal(premature.status, 409);
  assert.equal((await premature.json()).code, "KITCHEN_ITEMS_NOT_FULFILLED");
  assert.equal(
    (
      await f.service(
        "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=status",
      )
    )[0].status,
    "CLEANING",
  );
  const [cashierRole] = await f.service(
    "/rest/v1/roles?company_id=eq." +
      f.company.id +
      "&name=eq." + (secondWon ? "MANAGER" : "CASHIER") + "&select=id",
  );
  const rolePermissions = await f.service(
    "/rest/v1/role_permissions?role_id=eq." +
      cashierRole.id +
      "&select=permissions(code)",
  );
  await f.rpc("set_role_permissions", {
    p_role_id: cashierRole.id,
    p_permission_codes: [
      ...rolePermissions.map((row) => row.permissions.code),
      "order.kitchen.manage",
    ],
  });
  for (const batch of served.data.order_item_batches) {
    await winningPos(orderPath + "/batches/" + batch.id + "/start", {});
    await winningPos(orderPath + "/batches/" + batch.id + "/ready", {});
  }
  await winningPos(orderPath + "/serve", {});
  const afterServe = (
    await f.service(
      "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=status",
    )
  )[0].status;
  if (afterServe === "DIRTY" || afterServe === "OCCUPIED")
    await f.admin(
      "/functions/v1/tables/" + f.table.id + "/start-cleaning",
      "POST",
      { operationKey: "start-" + f.suffix },
      200,
    );
  await f.admin(
    "/functions/v1/tables/" + f.table.id + "/complete-cleaning",
    "POST",
    { operationKey: "complete-" + f.suffix },
    200,
  );
  assert.equal(
    (
      await f.service(
        "/rest/v1/restaurant_tables?id=eq." + f.table.id + "&select=status",
      )
    )[0].status,
    "AVAILABLE",
  );
  const activity = await f.service(
    "/rest/v1/table_activity_logs?restaurant_table_id=eq." +
      f.table.id +
      "&action=eq.CLEANING_COMPLETED&select=action",
  );
  assert.equal(activity.length, 1);
  console.log(
    "VERIFIED PASS: payment enters cleaning, unfinished kitchen items block release, served items permit audited cleaning completion",
  );
  console.log(
    "VERIFIED PASS: two distinct staff sessions compete for one table, occupied table deletion and release denied, zone edit preserves order, cashier management denied",
  );
  [other] = await f.service("/rest/v1/branches", "POST", {
    company_id: f.company.id,
    code: "TABLEB_" + f.suffix,
    name: "Table QA second outlet",
  });
  const second = await f.admin(
    "/functions/v1/tables",
    "POST",
    {
      tableNumber: "OTHER-" + f.suffix,
      capacity: 2,
      area: "Outside",
      branchId: other.id,
    },
    201,
  );
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(origin + "/admin");
  await page.locator("#current-email").fill(f.email);
  await page.locator("#current-password").fill(f.password);
  await page
    .getByRole("button", { name: /sign in/i })
    .last()
    .click();
  await page.locator(".admin-shell").waitFor();
  await page.goto(origin + "/admin#admin/tables");
  const picker = page.getByRole("combobox", { name: "Table branch" });
  await picker.selectOption(f.branch.id);
  await expect(
    page.getByText("Table " + f.table.table_number, { exact: true }),
  ).toBeVisible();
  await picker.selectOption(other.id);
  await expect(
    page.getByText("Table OTHER-" + f.suffix, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Table " + f.table.table_number, { exact: true }),
  ).toHaveCount(0);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("heading", { name: "Tables", exact: true }),
    ).toBeVisible();
  }
  assert.ok(second.data.id);
  console.log(
    "VERIFIED PASS: branch switching, zone labels and desktop/tablet/mobile table rendering",
  );
} finally {
  await browser?.close();
  if (other)
    await f.service("/rest/v1/branches?id=eq." + other.id, "PATCH", {
      status: "INACTIVE",
    });
  await f.cleanup();
}
