import assert from 'node:assert/strict';
import { getLocalSupabaseStatus } from './local-supabase-status.mjs';

export async function getLocalPosAppOrigin() {
  const appUrl = new URL(process.env.POS_TEST_APP_URL || 'http://127.0.0.1:5173');
  assert.ok(appUrl.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(appUrl.hostname), 'Local Vite origin required');
  const response = await fetch(`${appUrl.origin}/src/config/env.js`);
  const source = response.ok ? await response.text() : '';
  const viteEnv = source.match(/import\.meta\.env\s*=\s*(\{[^\n]+?\});/);
  assert.ok(viteEnv, 'Local Vite development environment was not found');
  const { VITE_SUPABASE_URL: backend } = JSON.parse(viteEnv[1]);
  const expectedBackend = process.env.POS_TEST_API_URL || 'http://127.0.0.1:54321';
  assert.ok(backend && new URL(backend).origin === new URL(expectedBackend).origin, 'Browser must use the local fixture backend');
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(backend).hostname), 'Local Supabase required');
  return appUrl.origin;
}

export async function createPosAuditFixture() {
  const local = getLocalSupabaseStatus();
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(local.API_URL).hostname), 'Local fixtures only');
  const suffix = crypto.randomUUID().slice(0, 8).toUpperCase();
  const secrets = [local.ANON_KEY, local.SERVICE_ROLE_KEY];
  const fixture = { local, secrets, staff: {}, suffix };
  const sanitize = value => {
    let result = String(value);
    for (const secret of secrets) if (secret) result = result.split(secret).join('[REDACTED]');
    return result.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED JWT]');
  };
  async function request(path, { token = local.SERVICE_ROLE_KEY, proof, method = 'GET', body, expected } = {}) {
    const response = await fetch(local.API_URL + path, {
      method, headers: { apikey: local.ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(proof ? { 'x-pos-device-credential': proof } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (expected !== undefined) assert.ok([expected].flat().includes(response.status), sanitize(`${method} ${path.split('?')[0]} HTTP ${response.status}: ${payload?.message || payload?.error || payload?.code || ''}`));
    else assert.ok(response.ok, sanitize(`${method} ${path.split('?')[0]} HTTP ${response.status}: ${payload?.message || payload?.error || payload?.code || ''}`));
    return payload;
  }
  const service = (path, method, body) => request(path, { method, body });
  const admin = (path, method, body, expected) => request(path, { token: fixture.adminToken, method, body, expected });
  const rpc = async (name, body) => {
    if (name === 'set_role_permissions') {
      const snapshots = await admin('/rest/v1/rpc/list_role_permission_snapshots', 'POST', {});
      const snapshot = snapshots.find(item => item.role_id === body.p_role_id);
      if (!snapshot) throw new Error('Role permission snapshot unavailable for local fixture');
      return admin('/rest/v1/rpc/set_role_permissions_checked', 'POST', { ...body, p_expected_permission_codes: snapshot.permission_codes });
    }
    return admin('/rest/v1/rpc/' + name, 'POST', body);
  };
  fixture.request = request; fixture.admin = admin; fixture.rpc = rpc; fixture.service = service; fixture.sanitize = sanitize;
  fixture.cleanup = async () => {
    // Browser auth lifecycle tests may revoke the original fixture session.
    if (fixture.email && fixture.password && fixture.adminToken) {
      const fresh = await request('/auth/v1/token?grant_type=password', { token: local.ANON_KEY, method: 'POST', body: { email: fixture.email, password: fixture.password } });
      fixture.adminToken = fresh.access_token; secrets.push(fresh.access_token, fresh.refresh_token);
    }
    if (fixture.adminToken && fixture.branch) {
      const orders = await service(`/rest/v1/orders?branch_id=eq.${fixture.branch.id}&select=id,status,payment_status`);
      for (const order of orders.filter(row => !['COMPLETED', 'CANCELLED'].includes(row.status) && row.payment_status === 'UNPAID')) {
        await admin(`/functions/v1/orders/${order.id}/cancel`, 'POST', { reason: 'Local browser audit fixture retired' }, [200, 409]);
      }
      const shifts = await service(`/rest/v1/cashier_shifts?branch_id=eq.${fixture.branch.id}&status=eq.OPEN&select=id,opening_float`);
      for (const shift of shifts) await rpc('force_close_cashier_shift', { p_shift_id: shift.id, p_actual_cash: shift.opening_float, p_reason: 'Local browser audit fixture retired' });
      if (fixture.terminal) await rpc('manage_terminal_device', { p_terminal_id: fixture.terminal.id, p_action: 'REVOKE', p_reason: 'Local browser audit fixture retired' });
      const [branch] = await service(`/rest/v1/branches?id=eq.${fixture.branch.id}&select=id,code,name,address,phone,timezone,revision`);
      await rpc('save_branch', { p_id: branch.id, p_payload: { ...branch, status: 'INACTIVE' }, p_expected_revision: branch.revision });
    }
    if (fixture.company) {
      await service(`/rest/v1/profiles?company_id=eq.${fixture.company.id}`, 'PATCH', { status: 'INACTIVE' });
      await service(`/rest/v1/staff?company_id=eq.${fixture.company.id}`, 'PATCH', { active: false });
      const staff = await service(`/rest/v1/staff?company_id=eq.${fixture.company.id}&select=id`);
      if (staff.length) await service(`/rest/v1/staff_pin_credentials_v2?staff_id=in.(${staff.map(row => row.id).join(',')})`, 'PATCH', { status: 'SETUP_REQUIRED', pin_hash: null, failed_attempts: 0, locked_until: null });
      await service(`/rest/v1/companies?id=eq.${fixture.company.id}`, 'PATCH', { status: 'INACTIVE' });
    }
    // Financial, terminal and audit identities are retired, never erased.
  };
  try {
    [fixture.company] = await service('/rest/v1/companies', 'POST', { code: `AUD${suffix}`, name: `Browser audit ${suffix}`, status: 'ACTIVE' });
    const [adminRole] = await service(`/rest/v1/roles?company_id=eq.${fixture.company.id}&name=eq.ADMIN&scope=eq.COMPANY&select=id`);
    fixture.email = `browser-audit-${suffix.toLowerCase()}@example.invalid`;
    fixture.password = crypto.randomUUID() + crypto.randomUUID(); secrets.push(fixture.password);
    const user = await service('/auth/v1/admin/users', 'POST', { email: fixture.email, password: fixture.password, email_confirm: true });
    fixture.adminAuthId = user.id;
    await service(`/rest/v1/profiles?id=eq.${user.id}`, 'PATCH', { name: 'Browser audit administrator', company_id: fixture.company.id, branch_id: null, default_branch_id: null, role_id: adminRole.id, role_name: 'ADMIN', status: 'ACTIVE' });
    const auth = await request('/auth/v1/token?grant_type=password', { token: local.ANON_KEY, method: 'POST', body: { email: fixture.email, password: fixture.password } });
    fixture.adminToken = auth.access_token; secrets.push(auth.access_token, auth.refresh_token);
    fixture.branch = await rpc('save_branch', { p_id: null, p_payload: { code: `BA${suffix}`, name: 'Browser audit outlet', address: 'Local automated fixture', phone: '+60123456789', timezone: 'Asia/Kuala_Lumpur', status: 'ACTIVE' }, p_expected_revision: null });
    await service(`/rest/v1/profiles?id=eq.${user.id}`, 'PATCH', { branch_id: fixture.branch.id, default_branch_id: fixture.branch.id });
    // Reporting is granted only to the new fixture company's manager role.
    const [manager] = await service(`/rest/v1/roles?company_id=eq.${fixture.company.id}&name=eq.MANAGER&select=id`);
    const assigned = await service(`/rest/v1/role_permissions?role_id=eq.${manager.id}&select=permissions(code)`);
    await rpc('set_role_permissions', { p_role_id: manager.id, p_permission_codes: [...new Set([...assigned.map(row => row.permissions.code), 'report.view'])] });
    const [waiter] = await service(`/rest/v1/roles?company_id=eq.${fixture.company.id}&name=eq.WAITER&select=id`);
    const waiterAssigned = await service(`/rest/v1/role_permissions?role_id=eq.${waiter.id}&select=permissions(code)`);
    await rpc('set_role_permissions', { p_role_id: waiter.id, p_permission_codes: [...new Set([...waiterAssigned.map(row => row.permissions.code), 'order.edit', 'order.submit'])] });
    fixture.terminal = await rpc('save_pos_terminal', { p_id: null, p_branch_id: fixture.branch.id, p_code: `BA${suffix}`, p_name: 'Browser audit register', p_type: 'CASHIER' });
    await rpc('save_terminal_access', { p_terminal_id: fixture.terminal.id, p_access_mode: 'ALL_BRANCH_STAFF', p_allowed_roles: ['CASHIER', 'MANAGER', 'KITCHEN', 'WAITER'], p_staff_ids: [] });
    const activation = await rpc('create_terminal_activation_code', { p_terminal_id: fixture.terminal.id, p_force_new: true });
    fixture.activation = activation; secrets.push(activation.code);
    for (const role of ['CASHIER', 'MANAGER', 'KITCHEN', 'WAITER']) {
      const result = await admin('/functions/v1/admin-users', 'POST', { name: `Audit ${role.toLowerCase()}`, staffCode: `${role.slice(0, 3)}${suffix}`, role, branchId: fixture.branch.id, pinMode: 'ADMIN_TEMPORARY' }, 201);
      let pin;
      do { pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0'); } while (/^(\d)\1{5}$/.test(pin) || ['012345','123456','234567','345678','456789','567890','987654','876543','765432','654321','543210'].includes(pin) || Object.values(fixture.staff).some(staff => staff.pin === pin));
      fixture.staff[role] = { ...result.data, pin, temporaryPin: result.data.temporaryPin, name: `Audit ${role.toLowerCase()}` };
      secrets.push(pin, result.data.temporaryPin);
    }
    [fixture.category] = await service('/rest/v1/categories', 'POST', { name: `Audit meals ${suffix}`, company_id: fixture.company.id, branch_id: fixture.branch.id, status: true });
    [fixture.product] = await service('/rest/v1/products', 'POST', { category_id: fixture.category.id, product_name: `Audit meal ${suffix}`, company_id: fixture.company.id, branch_id: fixture.branch.id, cost_price: 3, sell_price: 20, status: true, is_available: true });
    [fixture.table] = await service('/rest/v1/restaurant_tables', 'POST', { branch_id: fixture.branch.id, table_number: `AUD-${suffix}`, capacity: 4, area: 'Audit', status: 'AVAILABLE', is_active: true });
    return fixture;
  } catch (cause) { await fixture.cleanup(); throw new Error(sanitize(cause.message)); }
}
