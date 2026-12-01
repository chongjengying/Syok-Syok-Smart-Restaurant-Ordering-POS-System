import { useCallback, useEffect, useState } from 'react';
import { listSelectableStaff, setOwnStaffPin, startStaffPinSession } from '../features/auth/authService';

export function useStaffHandoff(enabled, currentUserId) {
  const [staff, setStaff] = useState([]);
  const [selected, setSelected] = useState(null);
  const [isLoading, setIsLoading] = useState(Boolean(enabled));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [pinResetRequired, setPinResetRequired] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setIsLoading(true);
    try {
      const result = await listSelectableStaff();
      const available = result.data || [];
      setStaff(available);
      setSelected(current => available.find(person => person.id === current?.id) || null);
      setError(result.error?.message || '');
      setErrorCode('');
    } catch {
      setStaff([]);
      setSelected(null);
      setError('Unable to load branch staff. Check the connection and retry.');
      setErrorCode('');
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => { if (enabled) void refresh(); }, [enabled, refresh]);

  const submitPin = useCallback(async (pin) => {
    if (!selected || isSubmitting) return false;
    setIsSubmitting(true);
    setError('');
    setErrorCode('');
    try {
      const result = await startStaffPinSession(selected.id, pin);
      if (result.error) {
        setError(result.error.message);
        setErrorCode(result.error.code || '');
        return { ok: false, pinResetRequired: false };
      }
      const mustResetPin = Boolean(result.data?.pinResetRequired);
      setPinResetRequired(mustResetPin);
      return { ok: true, pinResetRequired: mustResetPin };
    } catch {
      setError('Unable to verify the PIN. Check the connection and try again.');
      setErrorCode('NETWORK_ERROR');
      return { ok: false, pinResetRequired: false };
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, selected]);

  const setupPin = useCallback(async (pin) => {
    if (!selected || isSubmitting) return false;
    if (!pinResetRequired && selected.id !== currentUserId) {
      setError('This staff member must sign in with their own account to set a new PIN.');
      setErrorCode('PIN_SETUP_UNAUTHORIZED');
      return false;
    }
    setIsSubmitting(true);
    setError('');
    setErrorCode('');
    try {
      const result = await setOwnStaffPin(selected.id, pin);
      if (result.error) {
        setError(result.error.message);
        setErrorCode(result.error.code || 'PIN_SETUP_FAILED');
        return false;
      }
      setStaff(current => current.map(person => person.id === selected.id ? { ...person, pin_status: 'ACTIVE', pin_setup_required: false, temporary_pin_required: false } : person));
      setSelected(current => current ? { ...current, pin_status: 'ACTIVE', pin_setup_required: false, temporary_pin_required: false } : current);
      setPinResetRequired(false);
      globalThis.dispatchEvent?.(new CustomEvent('admin-staff-updated', { detail: { staffId: selected.id, pinStatus: 'ACTIVE' } }));
      return true;
    } catch {
      setError('Unable to save the PIN. Check the connection and try again.');
      setErrorCode('NETWORK_ERROR');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [currentUserId, isSubmitting, pinResetRequired, selected]);

  return { staff, selected, select: (value) => { setSelected(value); setError(''); setErrorCode(''); setPinResetRequired(false); }, cancel: () => { setSelected(null); setError(''); setErrorCode(''); setPinResetRequired(false); }, isLoading, isSubmitting, error, errorCode, pinResetRequired, refresh, submitPin, setupPin };
}
