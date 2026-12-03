import { supabase, accountSupabase, operatorSupabase, isOperatorMode, setOperatorMode, subscribeEffectiveAuth } from '../../infrastructure/supabase/client';
import { env } from '../../config/env';
import { getDeviceIdentifier } from '../../services/terminal-context.service';

const profileColumns = 'id, company_id, branch_id, name, username, email, role_name, status, created_at, updated_at, roles!profile_company_role_fk(name)';

export function createAuthAccount(email, password, fullName) {
  setOperatorMode(false);
  return accountSupabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, name: fullName, company_onboarding: true } },
  });
}

export function fetchCompanyOnboardingStatus() {
  return accountSupabase.rpc('get_company_onboarding_status');
}

export function fetchCompanyOwnerStatus() {
  return accountSupabase.rpc('is_company_owner');
}

export function fetchCompanyOnboardingDraft() {
  return accountSupabase.rpc('get_company_onboarding_draft');
}

export function saveCompanyOnboardingDraft(values) {
  return accountSupabase.rpc('save_company_onboarding_draft', { p_draft: values });
}

export function createOnboardingCompany(values) {
  return accountSupabase.rpc('create_onboarding_company', {
    p_name: values.companyName,
    p_code: values.companyCode,
    p_business_type: values.businessType,
    p_country: values.country,
    p_registration_no: values.registrationNo,
  });
}

export function updateOnboardingCompany(values) {
  return accountSupabase.rpc('update_onboarding_company', {
    p_name: values.companyName,
    p_code: values.companyCode,
    p_business_type: values.businessType,
    p_country: values.country,
    p_registration_no: values.registrationNo,
  });
}

export function completeOnboardingBranch(values) {
  const { branchName, branchCode, branchAddress, branchTimezone, branchCurrency, operatingHours, taxEnabled, taxName, taxRate, taxMode } = values;
  return accountSupabase.rpc('complete_onboarding_branch_details', { p_payload: { branchName, branchCode, branchAddress, branchTimezone, branchCurrency, operatingHours, taxEnabled, taxName, taxRate, taxMode } });
}

export function createAuthSession(email, password) {
  setOperatorMode(false);
  return accountSupabase.auth.signInWithPassword({ email, password });
}

export async function createAnonymousSession() {
  setOperatorMode(false);
  const current = await accountSupabase.auth.getSession();
  if (current.error) return current;
  if (current.data.session?.user?.is_anonymous) return { data: { session: current.data.session, user: current.data.session.user }, error: null };
  return accountSupabase.auth.signInAnonymously();
}

export function fetchMyStaffSession() {
  return supabase.rpc('get_my_staff_session');
}

export function fetchSelectableStaff() {
  return accountSupabase.rpc('list_authenticated_terminal_staff');
}

export function requestStaffPinExchange(userId, pin) {
  return accountSupabase.functions.invoke('staff-pin-session', { body: { staffId: userId, pin } });
}

export function persistOwnStaffPin(staffId, pin) {
  return supabase.rpc('set_authenticated_terminal_staff_pin', { p_staff_id: staffId, p_pin: pin });
}

export async function verifyStaffPinToken() {
  const { data, error } = await accountSupabase.auth.getSession();
  if (error || !data.session) return { data: null, error: error || new Error('TERMINAL_SESSION_EXPIRED') };
  // This is intentionally the terminal token, never a staff Auth token.
  const result = await operatorSupabase.auth.setSession(data.session);
  if (!result.error) setOperatorMode(true);
  return result;
}

export function fetchTerminalContext() {
  return accountSupabase.rpc('resolve_authenticated_terminal', { p_device_identifier: getDeviceIdentifier() });
}

export async function probeAuthHealth(signal) {
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: env.supabaseKey },
      signal,
    });
    return { data: response.ok, error: response.ok ? null : new Error('AUTH_HEALTH_UNAVAILABLE') };
  } catch (error) {
    return { data: false, error };
  }
}

export function resendSignupConfirmation(email) {
  return accountSupabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: window.location.origin },
  });
}

export function requestPasswordRecovery(email) {
  return accountSupabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
}

export function replacePassword(password) {
  return accountSupabase.auth.updateUser({ password });
}

export function recordSuccessfulLogin() {
  return supabase.rpc('record_my_login');
}

export async function destroyAuthSession() {
  if (isOperatorMode()) {
    const ended = await operatorSupabase.rpc('end_terminal_staff_session');
    if (ended.error) return ended;
  }
  await operatorSupabase.auth.stopAutoRefresh();
  setOperatorMode(false);
  return accountSupabase.auth.signOut();
}

export function fetchAuthUser() {
  return supabase.auth.getUser();
}

export function fetchAuthSession() {
  return supabase.auth.getSession();
}

export function subscribeToAuthState(onChange) {
  return subscribeEffectiveAuth(onChange);
}

export function fetchProfile(userId) {
  return accountSupabase
    .from('profiles')
    .select(profileColumns)
    .eq('id', userId)
    .maybeSingle();
}

export function fetchStaffProfiles() {
  return supabase
    .from('profiles')
    .select(profileColumns)
    .order('created_at', { ascending: false });
}

export function patchStaffAccess(userId, values) {
  return supabase.rpc('admin_update_staff', {
    p_user_id: userId,
    p_payload: { role: values.role_name, status: values.status },
  });
}

export function patchProfile(userId, values) {
  return supabase
    .from('profiles')
    .update(values)
    .eq('id', userId)
    .select(profileColumns)
    .single();
}

export function patchAuthMetadata(values) {
  return supabase.auth.updateUser({ data: values });
}
