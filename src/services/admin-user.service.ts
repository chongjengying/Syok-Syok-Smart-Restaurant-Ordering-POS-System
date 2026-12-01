import { fetchAdminUsers, fetchAdminStaffDetail, fetchAdminStaffPermissions, updateAdminStaffPermissions, inviteAdminUser, requireStaffPinSetup, updateAdminUser } from '../repositories/admin.repository';
export const getAdminStaffDetail = fetchAdminStaffDetail;
export const getAdminStaffPermissions = fetchAdminStaffPermissions;
export const saveAdminStaffPermissions = updateAdminStaffPermissions;
export const getAdminUsers = (search = '', page = 1) => fetchAdminUsers(search, page);
export const createStaffInvitation = (input: Record<string, unknown>) => inviteAdminUser(input);
export const editStaffAccount = (input: Record<string, unknown>) => updateAdminUser(input);
export const requestStaffPasswordReset = (userId: string) => updateAdminUser({ userId, action: 'reset-password' });
export const requestStaffPinSetup = async (userId: string) => {
  const result = await requireStaffPinSetup(userId);
  if (!result.error && result.data?.ok === false) {
    return { data: null, error: new Error(result.data.code === 'PIN_RESET_RATE_LIMITED'
      ? 'Too many PIN reset attempts. Wait up to ten minutes before trying again.'
      : 'You do not have permission to reset this staff member’s PIN.') };
  }
  if (!result.error && !/^\d{6}$/.test(String(result.data?.temporaryPin || ''))) {
    return { data: null, error: new Error('The reset response did not include a temporary PIN. Check the staff PIN status before requesting another reset.') };
  }
  return result;
};
