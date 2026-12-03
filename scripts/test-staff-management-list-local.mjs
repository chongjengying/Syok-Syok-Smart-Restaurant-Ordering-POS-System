import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import {
  createPosAuditFixture,
  getLocalPosAppOrigin,
} from "./pos-audit-fixture-local.mjs";
const origin = await getLocalPosAppOrigin();
const f = await createPosAuditFixture();
let browser;
try {
  for (let i = 0; i < 26; i++)
    await f.service("/rest/v1/rpc/create_admin_staff_record", "POST", {
      p_branch_id: f.branch.id,
      p_staff_code: `LIST_${f.suffix}_${i}`,
      p_name: `List staff ${String(i).padStart(2, "0")}`,
      p_role: "CASHIER",
      p_temporary_pin: f.staff.CASHIER.pin,
      p_email: `list-${i}-${f.suffix}@example.invalid`,
      p_phone: "0123456789",
    });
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
  await page.goto(origin + "/admin#admin/users");
  const nav = page.getByRole("navigation", { name: "Staff pagination" });
  await expect(nav).toContainText("30 staff");
  await expect(page.locator("tbody tr")).toHaveCount(25);
  await nav.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(5);
  await expect(nav).toContainText("Page 2 of 2");
  await page
    .getByRole("textbox", { name: "Search staff" })
    .fill(`list-0-${f.suffix}@example.invalid`);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("List staff 00");
  await expect(nav).toContainText("Page 1 of 1");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(nav).toContainText("30 staff");
  await page
    .getByRole("combobox", { name: "Filter by status" })
    .selectOption("INACTIVE");
  await expect(page.locator("tbody")).toContainText("No staff records found");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.getByRole("heading", { name: "Staff", exact: true }).isVisible(),
  );
  console.log(
    "VERIFIED PASS: real staff list, contact search, pagination, filters/reset, empty results and mobile rendering",
  );
} finally {
  await browser?.close();
  await f.cleanup();
}
