import { fetchMyPermissions, fetchRolesAndPermissions, insertAdminRole, persistRolePermissions, setAdminRoleStatus } from '../repositories/admin.repository';

export async function getMyPermissions() {
  const result = await fetchMyPermissions();
  return { data: result.data || [], error: result.error };
}
export async function getRolePermissionMatrix() {
  const [roles, permissions, assignments, snapshots] = await fetchRolesAndPermissions();
  const error = roles.error || permissions.error || assignments.error || snapshots.error;
  if (error) return { data: null, error };
  return { data: { roles: roles.data || [], permissions: permissions.data || [], assignments: assignments.data || [], snapshots: snapshots.data || [] }, error: null };
}
export async function getAssignableRoles() {
  const result = await getRolePermissionMatrix();
  return { data: (result.data?.roles || []).filter((role: { name?: string; is_active?: boolean }) => role.name !== 'ADMIN' && role.is_active !== false), error: result.error };
}
export const saveRolePermissions = (roleId: string, codes: string[], expected: string[]) => persistRolePermissions(roleId, codes, expected);
export const setRoleActive = (roleId: string, active: boolean) => setAdminRoleStatus(roleId, active);
export function createRole(name: string, description: string) {
  const normalizedName = name.trim().toUpperCase();
  const normalizedDescription = description.trim();
  if (!/^[A-Z][A-Z0-9_]{1,49}$/.test(normalizedName)) return Promise.resolve({ data: null, error: new Error('Role name must be 2–50 characters using uppercase letters, numbers, or underscores.') });
  if (normalizedDescription.length > 500) return Promise.resolve({ data: null, error: new Error('Description must not exceed 500 characters.') });
  return insertAdminRole(normalizedName, normalizedDescription);
}
