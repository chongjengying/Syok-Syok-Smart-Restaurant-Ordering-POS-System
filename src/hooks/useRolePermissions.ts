import { useCallback, useEffect, useRef, useState } from 'react';
import { createRole, getRolePermissionMatrix, saveRolePermissions, setRoleActive } from '../services/admin-permission.service';

export function useRolePermissions() {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submitting = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    setIsLoading(true);
    try {
      const result = await getRolePermissionMatrix();
      if (request !== generation.current) return false;
      if (result.error) throw result.error;
      setData(result.data);
      setError('');
      return true;
    } catch (cause) {
      if (request === generation.current) setError(cause instanceof Error ? cause.message : 'Unable to load permissions.');
      return false;
    } finally {
      if (request === generation.current) setIsLoading(false);
    }
  }, []);
  const invalidate = useCallback(() => { ++generation.current; }, []);
  useEffect(() => {
    void refresh();
    return invalidate;
  }, [refresh, invalidate]);
  const run = async (operation: () => Promise<any>, message: string, notify = false) => {
    if (submitting.current) return null;
    submitting.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await operation();
      if (result.error) throw result.error;
      if (notify) globalThis.dispatchEvent?.(new Event('pos-permissions-changed'));
      const refreshed = await refresh();
      setNotice(refreshed ? message : message + ' Reload the directory to see the latest state.');
      return result.data ?? true;
    } catch (cause) {
      const message = (cause as { message?: string })?.message || 'Unable to update this role.';
      setError(message.includes('ROLE_PERMISSIONS_CHANGED') ? 'Permissions changed in another session. Reload the directory and review the latest permissions before saving.' : message);
      return null;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return {
    data, isLoading, busy, error, notice, refresh,
    save: async (id: string, codes: string[], expected: string[]) =>
      (await run(() => saveRolePermissions(id, codes, expected), 'Permissions updated.', true)) !== null,
    add: (name: string, description: string) =>
      run(() => createRole(name, description), 'Role created. Assign permissions before using it.'),
    setActive: async (id: string, active: boolean) =>
      (await run(() => setRoleActive(id, active), active ? 'Role activated.' : 'Role deactivated.', true)) !== null,
  };
}
