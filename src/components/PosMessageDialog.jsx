import React, { useRef, useState } from 'react';
import { AlertCircle, HelpCircle, Loader2 } from 'lucide-react';
import AccessibleDialog from './admin/AccessibleDialog';
import { getErrorCode, getUserErrorMessage } from '../shared/errorMessages';

export default function PosMessageDialog({ title, message, onClose, onConfirm, confirmLabel = 'Confirm', error = false }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const pending = useRef(false);
  const close = () => { if (!pending.current) onClose(); };
  const confirm = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true);
    try {
      const result = await onConfirm();
      if (result?.handled) { onClose(); return; }
      if (result?.error) { setFailure(getUserErrorMessage(result.error, 'Unable to complete this action. Please try again.')); return; }
      onClose();
    } catch (cause) {
      setFailure(getErrorCode(cause) === 'ACTIVE_SHIFT_SIGN_OUT_BLOCKED' ? getUserErrorMessage(cause) : 'Unable to complete this action. Check the connection and try again.');
    } finally { pending.current = false; setBusy(false); }
  };
  const Icon = error || failure ? AlertCircle : HelpCircle;
  return <AccessibleDialog title={title} onClose={close} dismissOnBackdrop={false} className="max-w-md" panelClassName="rounded-2xl border border-white/15 bg-[#171d22] p-6 shadow-2xl">
    <div className="text-center text-white">
      <Icon aria-hidden="true" size={40} className={`mx-auto ${error || failure ? 'text-red-400' : 'text-[#ffca28]'}`} />
      <h2 className="mt-4 text-xl font-bold">{failure ? 'Action unsuccessful' : title}</h2>
      <p role={error || failure ? 'alert' : undefined} className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-300">{failure || message}</p>
      <div className="mt-6 flex gap-3">
        {onConfirm && !failure && <button type="button" disabled={busy} onClick={close} className="min-h-12 flex-1 rounded-xl border border-white/20 px-4 font-semibold text-slate-200 disabled:opacity-50">Cancel</button>}
        <button type="button" disabled={busy} onClick={onConfirm && !failure ? confirm : close} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffca28] px-4 font-bold text-slate-950 disabled:opacity-60">{busy && <Loader2 size={18} className="animate-spin"/>}{busy ? 'Please wait…' : onConfirm && !failure ? confirmLabel : 'OK'}</button>
      </div>
    </div>
  </AccessibleDialog>;
}
