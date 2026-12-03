import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import {
  createPosAuditFixture,
  getLocalPosAppOrigin,
} from "./pos-audit-fixture-local.mjs";
const origin = await getLocalPosAppOrigin(),
  f = await createPosAuditFixture();
let browser, secondBranch;
try {
  await f.service("/rest/v1/companies?id=eq." + f.company.id, "PATCH", {
    receipt_configuration: { footerNote: "Company footer" },
  });
  const [branch] = await f.service(
    "/rest/v1/branches?id=eq." + f.branch.id + "&select=id,revision",
  );
  await f.rpc("save_branch_configuration", {
    p_branch_id: branch.id,
    p_patch: { receipt_config: { receiptFooter: "Branch footer" } },
    p_expected_revision: branch.revision,
  });
  const auth = await f.request("/auth/v1/signup", {
    token: f.local.ANON_KEY,
    method: "POST",
    body: {},
  });
  f.secrets.push(auth.access_token, auth.refresh_token);
  const device = crypto.randomUUID() + crypto.randomUUID();
  const binding = await f.request("/rest/v1/rpc/activate_terminal_with_code", {
    token: auth.access_token,
    method: "POST",
    body: {
      p_code: f.activation.code,
      p_device_identifier: device,
      p_device_name: "Receipt settings test",
    },
  });
  f.secrets.push(binding.terminalCredential);
  const pos = (path, body) =>
    f.request(path, {
      token: auth.access_token,
      proof: binding.terminalCredential,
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
  const settings = await pos("/rest/v1/rpc/get_pos_display_settings", {});
  assert.equal(settings.receiptConfig.receiptFooter, "Branch footer");
  assert.equal(settings.receiptConfig.footerNote, "Branch footer");
  assert.equal(settings.restaurantInfo.addressLine1, "Local automated fixture");
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(origin + "/tests/e2e/tax-charges-harness.html");
  const footer = await page.evaluate(async (settings) => {
    const React = await import("/node_modules/.vite/deps/react.js");
    const ReactDOM =
      await import("/node_modules/.vite/deps/react-dom_client.js");
    const module = await import("/src/components/ThermalReceipt.jsx");
    const element = document.createElement("div");
    document.body.appendChild(element);
    const root = (ReactDOM.createRoot || ReactDOM.default.createRoot)(element);
    root.render(
      (React.createElement || React.default.createElement)(
        module.ReceiptPaper,
        { settings, title: "Receipt" },
        null,
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    const text = element.textContent;
    root.unmount();
    return text;
  }, settings);
  assert.ok(
    footer.includes("Branch footer"),
    "Expected branch footer on receipt when company default is present",
  );
  console.log(
    "VERIFIED PASS: branch footer overrides company default on the rendered receipt",
  );
  await pos('/rest/v1/rpc/open_cashier_shift',{p_opening_float:50});
  const created=await pos('/functions/v1/orders',{draft:true,diningMode:'dine-in',tableId:f.table.id,idempotencyKey:'receipt-draft-'+f.suffix});
  const orderPath='/functions/v1/orders/'+created.data.id;
  const draft=await f.request(orderPath,{token:auth.access_token,proof:binding.terminalCredential});
  await pos(orderPath+'/draft-items',{items:[{productId:f.product.id,quantity:1,optionIds:[],specialRequest:'',serviceMode:'DINE_IN'}],expectedVersion:draft.data.draft_version});
  await pos(orderPath+'/submit',{idempotencyKey:'receipt-submit-'+f.suffix});
  const submitted=await f.request(orderPath,{token:auth.access_token,proof:binding.terminalCredential});
  await pos('/functions/v1/payments',{orderId:created.data.id,paymentMethod:'CASH',finalAmount:Number(submitted.data.total),receivedAmount:100,idempotencyKey:'receipt-pay-'+f.suffix});
  const [receipt]=await f.service('/rest/v1/receipts?order_id=eq.'+created.data.id+'&select=restaurant_snapshot,financial_snapshot');
  assert.equal(receipt.restaurant_snapshot.configuration_snapshot_version,1);
  assert.equal(receipt.restaurant_snapshot.receipt_config.footerNote,'Branch footer');
  assert.equal(receipt.restaurant_snapshot.restaurant_info.branchName,f.branch.name);
  assert.equal(receipt.restaurant_snapshot.restaurant_info.addressLine1,'Local automated fixture');
  await f.service('/rest/v1/companies?id=eq.'+f.company.id,'PATCH',{receipt_configuration:{footerNote:'Changed company default'}});
  const afterCompanyChange=await pos('/rest/v1/rpc/get_pos_display_settings',{});
  assert.equal(afterCompanyChange.receiptConfig.footerNote,'Branch footer');
  const [current]=await f.service('/rest/v1/branches?id=eq.'+f.branch.id+'&select=id,revision');
  await f.rpc('save_branch_configuration',{p_branch_id:current.id,p_patch:{receipt_config:{receiptFooter:'Updated branch footer'}},p_expected_revision:current.revision});
  await f.service('/rest/v1/companies?id=eq.'+f.company.id,'PATCH',{receipt_configuration:{footerNote:'Updated company footer'}});
  let currentDisplay=await pos('/rest/v1/rpc/get_pos_display_settings',{});
  assert.equal(currentDisplay.receiptConfig.footerNote,'Updated branch footer');
  const [latestBranch]=await f.service('/rest/v1/branches?id=eq.'+f.branch.id+'&select=id,revision');
  await f.rpc('save_branch_configuration',{p_branch_id:latestBranch.id,p_patch:{receipt_config:{}},p_expected_revision:latestBranch.revision});
  currentDisplay=await pos('/rest/v1/rpc/get_pos_display_settings',{});
  assert.equal(currentDisplay.receiptConfig.footerNote,'Updated company footer');
  const [saved]=await f.service('/rest/v1/receipts?order_id=eq.'+created.data.id+'&select=restaurant_snapshot,financial_snapshot');
  assert.deepEqual(saved,receipt);
  console.log('VERIFIED PASS: company changes preserve branch overrides, missing branch override falls back to company, and paid receipt snapshots remain unchanged');

  [secondBranch]=await f.service('/rest/v1/branches','POST',{company_id:f.company.id,code:'RCP_'+f.suffix,name:'Second receipt branch',status:'ACTIVE'});
  await f.rpc('save_branch_configuration',{p_branch_id:secondBranch.id,p_patch:{receipt_config:{receiptFooter:'Second branch footer'}},p_expected_revision:secondBranch.revision});
  await f.rpc('assign_user_branch',{p_user_id:f.adminAuthId,p_branch_id:secondBranch.id,p_is_primary:true});
  const secondSettings=await f.rpc('get_pos_display_settings',{});
  assert.equal(secondSettings.receiptConfig.footerNote,'Second branch footer');
  await f.rpc('assign_user_branch',{p_user_id:f.adminAuthId,p_branch_id:f.branch.id,p_is_primary:true});
  const firstSettings=await f.rpc('get_pos_display_settings',{});
  assert.equal(firstSettings.receiptConfig.footerNote,'Updated company footer');
  console.log('VERIFIED PASS: two branches resolve their own footer and company fallback independently');


} finally {
  await browser?.close();
  if (secondBranch) {
    await f.rpc('assign_user_branch',{p_user_id:f.adminAuthId,p_branch_id:f.branch.id,p_is_primary:true});
    await f.service('/rest/v1/branches?id=eq.'+secondBranch.id,'PATCH',{status:'INACTIVE'});
  }
  await f.cleanup();
}
