import {
  createAuthAccount,
  createAuthSession,
  createAnonymousSession,
  fetchCompanyOnboardingStatus,
  fetchCompanyOwnerStatus,
  destroyAuthSession,
  fetchAuthSession,
  fetchAuthUser,
  fetchMyStaffSession,
  fetchSelectableStaff,
  fetchProfile,
  fetchStaffProfiles,
  fetchTerminalContext,
  patchAuthMetadata,
  persistOwnStaffPin,
  replacePassword,
  requestPasswordRecovery,
  resendSignupConfirmation,
  patchProfile,
  patchStaffAccess,
  probeAuthHealth,
  requestStaffPinExchange,
  recordSuccessfulLogin,
  subscribeToAuthState,
  verifyStaffPinToken,
} from './authRepository';
import { setOperatorMode, isOperatorMode } from '../../infrastructure/supabase/client';

export const isOperationalStaffSession = () => isOperatorMode();

export const AUTH_ERROR_CODES = Object.freeze({
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_NOT_CONFIRMED: 'EMAIL_NOT_CONFIRMED',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_EXISTS: 'ACCOUNT_EXISTS',
  PROFILE_REQUIRED: 'PROFILE_REQUIRED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  RATE_LIMITED: 'RATE_LIMITED',
  CONNECTION_FAILED: 'CONNECTION_FAILED',
  UNKNOWN: 'UNKNOWN',
});

function authError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function mapAuthenticationError(error) {
  const message = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '').toLowerCase();
  const status = Number(error?.status || 0);
  if (!navigator.onLine || status >= 500 || message.includes('fetch') || message.includes('network')) {
    return authError(AUTH_ERROR_CODES.CONNECTION_FAILED, 'Unable to reach the POS service. Check the connection and try again.');
  }
  if (status === 429 || message.includes('rate limit') || message.includes('too many')) {
    return authError(AUTH_ERROR_CODES.RATE_LIMITED, 'Too many sign-in attempts. Wait a moment and try again.');
  }
  if (code === 'user_already_exists' || message.includes('user already registered') || message.includes('already registered')) {
    return authError(AUTH_ERROR_CODES.ACCOUNT_EXISTS, 'An account with this email already exists. Sign in or use Forgot password.');
  }
  if (message.includes('email not confirmed')) {
    return authError(AUTH_ERROR_CODES.EMAIL_NOT_CONFIRMED, 'Confirm your email address before signing in.');
  }
  if (message.includes('invalid login credentials') || status === 400) {
    return authError(AUTH_ERROR_CODES.INVALID_CREDENTIALS, 'The email or password is incorrect.');
  }
  if (status === 401 || message.includes('session') || message.includes('jwt')) {
    return authError(AUTH_ERROR_CODES.SESSION_EXPIRED, 'Your session has expired. Sign in again to continue.');
  }
  return authError(AUTH_ERROR_CODES.UNKNOWN, 'Sign-in could not be completed. Please try again.');
}

function validationError(message) {
  return { data: null, error: new Error(message) };
}

function mapProfile(profile, authUser) {
  return {
    id: profile.id,
    company_id: profile.company_id || profile.companyId || '',
    name: profile.name,
    username: profile.username || '',
    email: profile.email || authUser.email || '',
    role: profile.role || profile.roles?.name || profile.role_name || '',
    branchId: profile.branchId || profile.branch_id || '',
    permissions: Array.isArray(profile.permissions) ? profile.permissions : [],
    phone: authUser.user_metadata?.phone || '',
    avatar_url: authUser.user_metadata?.avatar_url || '',
    status: profile.status,
    created_at: profile.created_at,
  };
}

async function currentUser() {
  const { data, error } = await fetchAuthUser();
  if (error || !data.user) {
    return { data: null, error: error || new Error('No active user session.') };
  }
  return { data: data.user, error: null };
}

async function getAdminContext(authUser) {
  const result = await fetchProfile(authUser.id);
  if (result.error || !result.data) return null;
  const role = result.data.role_name || result.data.roles?.name || result.data.role;
  if (role !== 'ADMIN') return null;
  const owner = await fetchCompanyOwnerStatus();
  return { ...mapProfile(result.data, authUser), isCompanyOwner: !owner.error && owner.data === true };
}

async function getOnboardingContext(authUser) {
  if (isOperatorMode() || authUser.is_anonymous) return { data: null, error: null };
  const result = await fetchCompanyOnboardingStatus();
  if (result.error) return result;
  if (!['PENDING', 'BRANCH_PENDING'].includes(result.data)) return { data: null, error: null };
  return { data: { id: authUser.id, name: authUser.user_metadata?.full_name || '', email: authUser.email || '', role: 'COMPANY_ONBOARDING', onboardingStage: result.data, status: 'ACTIVE' }, error: null };
}

export async function signUp(email, password, fullName) {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = fullName.trim();
  if (!normalizedName) return validationError('Full name is required.');
  if (!normalizedEmail) return validationError('Email is required.');
  if (password.length < 8) return validationError('Password must be at least 8 characters long.');
  const result = await createAuthAccount(normalizedEmail, password, normalizedName);
  return result.error ? { data: null, error: mapAuthenticationError(result.error) } : result;
}

export async function signIn(email, password) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) return validationError('Email and password are required.');
  const result = await createAuthSession(normalizedEmail, password);
  if (result.error) return { data: null, error: mapAuthenticationError(result.error) };
  if (!result.data.user?.is_anonymous && !result.data.user?.email_confirmed_at) {
    await destroyAuthSession();
    return { data: null, error: authError(AUTH_ERROR_CODES.EMAIL_NOT_CONFIRMED, 'Confirm your email address before signing in.') };
  }

  const onboarding = await getOnboardingContext(result.data.user);
  if (onboarding.error) { await destroyAuthSession(); return { data: null, error: mapAuthenticationError(onboarding.error) }; }
  if (onboarding.data) return { data: { ...result.data, staff: onboarding.data }, error: null };

  // Resolve an email-authenticated administrator before attempting the
  // terminal fallback. Admin sessions must never be classified as devices.
  const admin = await getAdminContext(result.data.user);
  if (admin) {
    if (admin.status !== 'ACTIVE') {
      await destroyAuthSession();
      return { data: null, error: authError(AUTH_ERROR_CODES.ACCOUNT_INACTIVE, 'This administrator account is inactive. Contact a system administrator.') };
    }
    const audit = await recordSuccessfulLogin();
    if (audit.error) console.warn('Login audit could not be recorded.');
    return { data: { ...result.data, staff: admin }, error: null };
  }

  const staffResult = await fetchMyStaffSession();
  const staff = staffResult.data;
  if (staffResult.error) {
    await destroyAuthSession();
    return { data: null, error: mapAuthenticationError(staffResult.error) };
  }
  if (!staff) {
    const terminal = await fetchTerminalContext();
    if (terminal.data?.ok) return { data: { ...result.data, staff: { id: result.data.user.id, name: terminal.data.terminalCode, status: 'ACTIVE', role: 'TERMINAL', terminal: terminal.data } }, error: null };
    if (terminal.data?.code === 'TERMINAL_AUTH_NOT_BOUND') return { data: { ...result.data, staff: { id: result.data.user.id, name: result.data.user.email, status: 'ACTIVE', role: 'TERMINAL_SETUP' } }, error: null };
    await destroyAuthSession();
    return { data: null, error: authError(AUTH_ERROR_CODES.PROFILE_REQUIRED, 'An Administrator account or a registered terminal is required.') };
  }
  if (staff.status !== 'ACTIVE') {
    await destroyAuthSession();
    const locked = staff.status === 'LOCKED';
    return { data: null, error: authError(
      locked ? AUTH_ERROR_CODES.ACCOUNT_LOCKED : AUTH_ERROR_CODES.ACCOUNT_INACTIVE,
      locked ? 'This staff account is locked. Contact an administrator.' : 'This staff account is inactive. Contact a manager for access.'
    ) };
  }

  const audit = await recordSuccessfulLogin();
  if (audit.error) console.warn('Login audit could not be recorded.');
  return { data: { ...result.data, staff }, error: null };
}

export async function signInAnonymously() {
  const result = await createAnonymousSession();
  return result.error ? { data: null, error: mapAuthenticationError(result.error) } : result;
}

export async function resendConfirmation(email) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return validationError('Email is required.');
  const result = await resendSignupConfirmation(normalizedEmail);
  return result.error ? { data: null, error: mapAuthenticationError(result.error) } : result;
}

export async function sendPasswordReset(email) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return validationError('Email is required.');
  const result = await requestPasswordRecovery(normalizedEmail);
  return result.error ? { data: null, error: mapAuthenticationError(result.error) } : result;
}

export async function updatePassword(password) {
  if (password.length < 8) return validationError('Password must be at least 8 characters long.');
  const result = await replacePassword(password);
  return result.error ? { data: null, error: mapAuthenticationError(result.error) } : result;
}

export async function signOut() {
  const { error } = await destroyAuthSession();
  return { error };
}

export const logout = signOut;

export function getSession() {
  return fetchAuthSession();
}

export async function getValidatedSession() {
  const sessionResult = await fetchAuthSession();
  if (sessionResult.error) return { data: { session: null }, error: mapAuthenticationError(sessionResult.error) };
  if (!sessionResult.data.session) return { data: { session: null }, error: null };
  const userResult = await fetchAuthUser();
  if (userResult.error || !userResult.data.user) {
    const error = mapAuthenticationError(userResult.error);
    // A temporary Auth outage cannot establish that the credential is invalid.
    // Preserve it so the caller can retry; backend authorization remains required.
    if (error.code !== AUTH_ERROR_CODES.CONNECTION_FAILED) await destroyAuthSession();
    return { data: { session: null }, error };
  }
  if (!userResult.data.user.is_anonymous && !userResult.data.user.email_confirmed_at) {
    await destroyAuthSession();
    return { data: { session: null }, error: authError(AUTH_ERROR_CODES.EMAIL_NOT_CONFIRMED, 'Confirm your email address before signing in.') };
  }
  const onboarding = await getOnboardingContext(userResult.data.user);
  if (onboarding.error) return { data: { session: null }, error: mapAuthenticationError(onboarding.error) };
  if (onboarding.data) return { data: { session: sessionResult.data.session, staff: onboarding.data }, error: null };
  const admin = await getAdminContext(userResult.data.user);
  if (admin) {
    if (admin.status !== 'ACTIVE') {
      await destroyAuthSession();
      return { data: { session: null }, error: authError(AUTH_ERROR_CODES.ACCOUNT_INACTIVE, 'This administrator account is inactive. Contact a system administrator.') };
    }
    return { data: { session: sessionResult.data.session, staff: admin }, error: null };
  }
  const staffResult = await fetchMyStaffSession();
  if (staffResult.error) {
    return { data: { session: null }, error: mapAuthenticationError(staffResult.error) };
  }
  if (!staffResult.data) {
    setOperatorMode(false);
    const terminal = await fetchTerminalContext();
    if (terminal.error || typeof terminal.data?.ok !== 'boolean') {
      const { message, code, status } = terminal.error || {};
      // A failed terminal lookup does not invalidate the saved Auth session.
      return { data: { session: null }, error: mapAuthenticationError({ message, code, status: terminal.status || status }) };
    }
    const context = terminal.data;
    const staff = {
      id: userResult.data.user.id,
      name: context.ok ? context.terminalCode : 'Terminal setup',
      status: 'ACTIVE',
      role: context.ok ? 'TERMINAL' : 'TERMINAL_SETUP',
      terminal: context,
    };
    return { data: { session: sessionResult.data.session, staff }, error: null };
  }
  if (staffResult.data.status !== 'ACTIVE') {
    await destroyAuthSession();
    const status = staffResult.data?.status;
    return {
      data: { session: null },
      error: authError(
        status === 'LOCKED' ? AUTH_ERROR_CODES.ACCOUNT_LOCKED : status === 'INACTIVE' ? AUTH_ERROR_CODES.ACCOUNT_INACTIVE : AUTH_ERROR_CODES.PROFILE_REQUIRED,
        status === 'LOCKED' ? 'This staff account is locked. Contact an administrator.' : status === 'INACTIVE' ? 'This staff account is inactive. Contact a manager for access.' : 'A staff profile is required. Contact a manager for access.'
      ),
    };
  }
  return { data: { session: sessionResult.data.session, staff: staffResult.data }, error: null };
}

export function onAuthStateChange(onChange) {
  return subscribeToAuthState(onChange);
}

export async function checkAuthConnection(signal) {
  if (!navigator.onLine) return { data: 'OFFLINE', error: null };
  const result = await probeAuthHealth(signal);
  return { data: result.data ? 'ONLINE' : 'UNAVAILABLE', error: result.error };
}

export async function getUserProfile() {
  const userResult = await currentUser();
  if (userResult.error) return userResult;
  return fetchProfile(userResult.data.id);
}

export async function getProfile() {
  const userResult = await currentUser();
  if (userResult.error) return userResult;
  const onboarding = await getOnboardingContext(userResult.data);
  if (onboarding.error || onboarding.data) return onboarding;
  const admin = await getAdminContext(userResult.data);
  if (admin) return { data: admin, error: null };
  const staff = await fetchMyStaffSession();
  if (staff.data) return { data: mapProfile(staff.data, userResult.data), error: null };
  const terminal = await fetchTerminalContext();
  if (terminal.data?.ok) return { data: { id: userResult.data.id, name: terminal.data.terminalCode, username: '', email: userResult.data.email || '', role: 'TERMINAL', status: 'ACTIVE', created_at: userResult.data.created_at, terminal: terminal.data }, error: null };
  if (terminal.data?.ok === false) return { data: { id: userResult.data.id, name: 'Terminal setup', role: 'TERMINAL_SETUP', status: 'ACTIVE', terminal: terminal.data }, error: null };
  return { data: null, error: staff.error || new Error('No authorised identity context was found.') };
}

export async function getStaffSession() {
  const { data, error } = await fetchMyStaffSession();
  return { data, error: error ? mapAuthenticationError(error) : null };
}

export async function listSelectableStaff() {
  const result = await fetchSelectableStaff();
  if (result.error) return { data: [], error: new Error(result.error.message?.includes('TERMINAL') ? 'This browser needs an active registered terminal. Open Admin → Branches → Terminals to register it.' : 'Unable to load branch staff. Check the connection and retry.') };
  return { data: result.data || [], error: null };
}

export async function startStaffPinSession(userId, pin) {
  if (!userId || !/^\d{6}$/.test(pin)) return validationError('Enter your six-digit PIN.');
  const exchange = await requestStaffPinExchange(userId, pin);
  const tokenHash = exchange.data?.data?.staffSession;
  const pinResetRequired = Boolean(exchange.data?.data?.pinResetRequired);
  if (exchange.error || !tokenHash) {
    const context = exchange.error?.context;
    let body;
    try { body = context ? await context.json() : null; } catch { body = null; }
    const code = body?.code || exchange.error?.code;
    const message = code === 'RATE_LIMIT_EXCEEDED'
      ? 'Too many PIN attempts. Wait five minutes before trying again.'
      : ['SESSION_EXPIRED', 'AUTHENTICATION_REQUIRED', 'DEVICE_AUTHENTICATION_INVALID', 'DEVICE_REVOKED', 'DEVICE_NOT_ACTIVATED'].includes(code)
        ? 'Terminal access expired or is unavailable. Ask an administrator to sign in or activate this device again.'
      : code === 'PIN_LOCKED'
      ? 'This PIN is temporarily locked. Try again in five minutes.'
      : code === 'PIN_SETUP_REQUIRED'
        ? 'Set your six-digit POS PIN before signing in.'
      : ['INVALID_PIN', 'STAFF_ACCESS_DENIED', 'STAFF_NOT_FOUND', 'STAFF_INACTIVE', 'STAFF_ROLE_INACTIVE', 'STAFF_COMPANY_ACCESS_DENIED'].includes(code)
        ? 'Unable to sign in. Please verify your PIN or contact a manager.'
      : code === 'TERMINAL_UNAVAILABLE'
        ? 'This terminal is currently unavailable. Please contact an administrator.'
      : code === 'STAFF_OUTLET_ACCESS_DENIED'
        ? 'This staff member is not assigned to the terminal outlet.'
      : code === 'STAFF_TERMINAL_ACCESS_DENIED'
        ? 'This staff member is not allowed to use this terminal.'
      : code === 'STAFF_ALREADY_ACTIVE_ON_TERMINAL'
        ? 'You are already signed in on another terminal. Use Switch Staff there to hand over an open shift, or sign out there if the shift is closed. Then try again here.'
      : code === 'TERMINAL_SESSION_REJECTED'
        ? 'The staff PIN was accepted, but the terminal session could not be created. Check terminal access and try again.'
      : code === 'SERVER_ERROR'
        ? 'PIN verification service is unavailable. Check the connection and try again.'
      : code === 'STAFF_AUTH_UNAVAILABLE'
        ? 'This staff profile is not linked to a Supabase Auth account. Recreate or invite this staff account from Admin.'
        : 'Unable to verify the PIN. Check the connection and try again.';
    return { data: null, error: authError(code || 'PIN_EXCHANGE_FAILED', message) };
  }
  const verified = await verifyStaffPinToken();
  if (verified.error) return { data: null, error: mapAuthenticationError(verified.error) };
  const staff = await fetchMyStaffSession();
  if (staff.error || staff.data?.status !== 'ACTIVE') {
    await destroyAuthSession();
    return { data: null, error: authError(AUTH_ERROR_CODES.ACCOUNT_INACTIVE, 'This staff account is not available.') };
  }
  const audit = await recordSuccessfulLogin();
  if (audit.error) console.warn('Staff PIN login audit could not be recorded.');
  return { data: { session: verified.data.session, staff: staff.data, pinResetRequired }, error: null };
}

export function setOwnStaffPin(staffId, pin) {
  if (!staffId) return Promise.resolve({ data: null, error: new Error('Staff selection is required.') });
  if (!/^\d{6}$/.test(pin)) return Promise.resolve({ data: null, error: new Error('PIN must contain exactly six digits.') });
  if (/^(\d)\1{5}$/.test(pin) || ['012345', '123456', '234567', '345678', '456789', '567890', '987654', '876543', '765432', '654321', '543210'].includes(pin)) {
    return Promise.resolve({ data: null, error: new Error('Choose a less predictable six-digit PIN. Repeated or sequential digits are not allowed.') });
  }
  return persistOwnStaffPin(staffId, pin).then((result) => {
    if (!result.error) return result;
    const message = String(result.error.message || '');
    if (message.includes('STAFF_PIN_ALREADY_IN_USE')) return { data: null, error: new Error('That PIN is already assigned to another staff account. Choose a different PIN.') };
    if (message.includes('INVALID_STAFF_PIN')) return { data: null, error: new Error('Choose a less predictable six-digit PIN. Repeated or sequential digits are not allowed.') };
    if (message.includes('STAFF_SESSION_MISMATCH') || message.includes('ACTIVE_STAFF_SESSION_REQUIRED')) return { data: null, error: new Error('Verify this staff member’s temporary PIN on this terminal before setting a new PIN.') };
    if (message.includes('JWT') || message.includes('session') || message.includes('authentication')) return { data: null, error: new Error('Your session expired. Sign in again before setting the PIN.') };
    return { data: null, error: new Error(`Unable to save the PIN${result.error.code ? ` (${result.error.code})` : ''}. Please try again.`) };
  });
}

export function listStaffProfiles() {
  return fetchStaffProfiles();
}

export function updateStaffAccess(userId, role, status) {
  const allowedRoles = ['ADMIN', 'MANAGER', 'WAITER', 'KITCHEN'];
  const allowedStatuses = ['ACTIVE', 'INACTIVE', 'LOCKED'];
  if (!userId) return validationError('Staff account is required.');
  if (!allowedRoles.includes(role)) return validationError('Select a valid staff role.');
  if (!allowedStatuses.includes(status)) return validationError('Select a valid account status.');
  return patchStaffAccess(userId, { role_name: role, status });
}

export async function updateProfile(formData) {
  if (isOperatorMode()) return validationError('Operational staff details must be updated in Admin → Staff.');
  const name = formData.name?.trim();
  const username = formData.username?.trim().toLowerCase();
  const phone = formData.phone?.trim() || '';
  const avatarUrl = formData.avatarUrl?.trim() || '';

  if (!name) return validationError('Name is required.');
  if (!username || !/^[a-z0-9._-]{3,50}$/.test(username)) {
    return validationError('Username must be 3-50 characters using letters, numbers, dots, dashes, or underscores.');
  }
  if (phone.length > 30) return validationError('Phone number is too long.');
  if (avatarUrl.length > 500) return validationError('Avatar URL is too long.');

  const userResult = await currentUser();
  if (userResult.error) return userResult;
  const user = userResult.data;

  const profileResult = await patchProfile(user.id, { name, username });
  if (profileResult.error) return { data: null, error: profileResult.error };

  const metadataResult = await patchAuthMetadata({
    phone,
    avatar_url: avatarUrl || user.user_metadata?.avatar_url || '',
    full_name: name,
    name,
  });
  if (metadataResult.error) {
    return {
      data: null,
      error: new Error('Profile details were saved, but contact metadata could not be updated. Please retry.'),
    };
  }

  return {
    data: mapProfile(profileResult.data, metadataResult.data.user || user),
    error: null,
  };
}
