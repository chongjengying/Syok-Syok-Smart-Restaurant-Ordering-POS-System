import { Clock3 } from 'lucide-react';
import AccessibleDialog from './admin/AccessibleDialog';
import { translate } from '../utils/i18n';

export default function ActiveShiftDialog({ locked = false, onDismiss, onCloseShift, lang = 'en' }) {
  const tr = key => translate(lang, key);
  return <AccessibleDialog title={tr('activeShiftSignOutTitle')} onClose={onDismiss} className="max-w-md" panelClassName="rounded-2xl bg-white p-6 shadow-2xl">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-[#927113]"><Clock3 className="h-6 w-6"/></div>
    <h2 className="mt-4 text-xl font-bold text-slate-950">{tr('activeShiftSignOutTitle')}</h2>
    <p role="alert" className="mt-3 text-sm leading-6 text-slate-600">{tr('activeShiftSignOutMessage')}</p>
    {locked && <p className="mt-3 text-sm leading-6 text-slate-600">{tr('activeShiftUnlockHelp')}</p>}
    <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <button type="button" onClick={onDismiss} className="min-h-12 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{tr(locked ? 'activeShiftReturnLock' : 'activeShiftReturnPos')}</button>
      {!locked && onCloseShift && <button type="button" onClick={onCloseShift} className="min-h-12 rounded-xl bg-[#D8B632] px-4 text-sm font-bold text-[#241D09] hover:bg-[#C5A32D]">{tr('activeShiftGoToShift')}</button>}
    </div>
  </AccessibleDialog>;
}
