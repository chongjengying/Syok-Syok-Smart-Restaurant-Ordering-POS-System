import PosMessageDialog from './PosMessageDialog';
import AccessibleDialog from './admin/AccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Delete, Info, Search, ShieldCheck, UtensilsCrossed, X } from 'lucide-react';
import { APP_VERSION } from '../config/appVersion';

const requiresPinSetup = (staff) => Boolean(
  staff && (staff.pin_setup_required || !staff.pin_status || staff.pin_status === 'SETUP_REQUIRED' || staff.pin_status === 'NOT_CONFIGURED')
);

export default function StaffSelectorScreen({
  staff,
  selectedStaff,
  isLoading,
  isSubmitting,
  error,
  errorCode = '',
  isOnline,
  onSelect,
  onSubmit,
  onSetupPin,
  onSetupComplete,
  setupComplete = false,
  currentUserId,
  pinResetRequired,
  terminalContext,
  onCancel,
  onRetry,
  onSetUpTerminal,
  canConfigurePins,
  onConfigurePins,
  canSkip,
  onSkip,
}) {
  const [time, setTime] = useState(() => new Date());
  const [messageDismissed, setMessageDismissed] = useState(false);
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [resetStep, setResetStep] = useState('new');
  const [confirmError, setConfirmError] = useState('');
  const [showTerminalInfo, setShowTerminalInfo] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [setupExitPending, setSetupExitPending] = useState(false);
  const [setupExitError, setSetupExitError] = useState('');
  const setupExitLock = useRef(false);
  const message = confirmError || (selectedStaff ? error : '');
  const invalidPin = Boolean(selectedStaff && error && errorCode === 'INVALID_PIN' && !messageDismissed);
  const messageOpen = Boolean(message && !messageDismissed && !invalidPin);
  useEffect(() => { setMessageDismissed(false); }, [message]);
  const submitLock = useRef(false);
  const pinPanel = useRef(null);
  const pinTitle = useRef(null);
  const openTerminalInfo = event => {
    event.currentTarget.focus();
    setShowTerminalInfo(true);
  };
  useEffect(() => {
    const timer = window.setInterval(() => setTime(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setPin('');
    setNewPin('');
    setResetStep('new');
    setConfirmError('');
  }, [selectedStaff?.id, pinResetRequired]);
  useEffect(() => {
    if (!selectedStaff?.id) return;
    if (window.matchMedia('(max-width: 767px)').matches) pinPanel.current?.scrollIntoView({ block: 'start' });
    pinTitle.current?.focus({ preventScroll: true });
  }, [selectedStaff?.id]);
  const press = async (value) => {
    if (keypadDisabled || showTerminalInfo || submitLock.current) return;
    if (value === 'back') {
      setConfirmError('');
      setMessageDismissed(true);
      return setPin(current => current.slice(0, -1));
    }
    if (value === 'clear') {
      setPin('');
      setConfirmError('');
      setMessageDismissed(true);
      return;
    }
    if (value === 'submit') {
      if (!selectedStaff || pin.length !== 6 || !onSubmit) return;
      submitLock.current = true;
      try {
      const setupRequired = requiresPinSetup(selectedStaff);
      let ok = false;
      if ((pinResetRequired || setupRequired) && onSetupPin) {
        if (resetStep === 'new') {
          if (/^(\d)\1{5}$/.test(pin) || ['012345','123456','234567','345678','456789','567890','987654','876543','765432','654321','543210'].includes(pin)) {
            setConfirmError('Choose a PIN without repeated digits or a simple sequence.');
            setPin('');
            submitLock.current = false;
            return;
          }
          setNewPin(pin);
          setPin('');
          setResetStep('confirm');
          submitLock.current = false;
          return;
        }
        if (pin !== newPin) {
          setConfirmError('PINs do not match. Create a new PIN again.');
          setPin('');
          setNewPin('');
          setResetStep('new');
          submitLock.current = false;
          return;
        }
        ok = await onSetupPin(pin);
      } else {
        ok = setupRequired && onSetupPin ? await onSetupPin(pin) : await onSubmit(pin);
      }
      submitLock.current = false;
      setPin('');
      if (!ok) { setNewPin(''); setResetStep('new'); }
      if (ok && setupRequired) setPin('');
      if (ok && pinResetRequired) {
        setPin('');
        setNewPin('');
        setResetStep('new');
      }
      } catch {
        setPin('');
        setNewPin('');
        setResetStep('new');
        setConfirmError('Unable to complete sign-in. Check the connection and try again.');
      } finally {
        submitLock.current = false;
      }
      return;
    }
    setConfirmError('');
    setMessageDismissed(true);
    setPin(current => current.length < 6 ? `${current}${value}` : current);
  };
  useEffect(() => {
    const keydown = (event) => {
      if (!selectedStaff || setupComplete || showTerminalInfo || messageOpen || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); void press(event.key); }
      if (event.key === 'Backspace') { event.preventDefault(); void press('back'); }
      if (event.key === 'Delete') { event.preventDefault(); void press('clear'); }
      if (event.key === 'Enter' && !(event.target instanceof HTMLElement && event.target.closest('button'))) { event.preventDefault(); void press('submit'); }
      if (event.key === 'Escape' && selectedStaff && onCancel) { event.preventDefault(); onCancel(); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  const normalizedStaffSearch = staffSearch.trim().toLowerCase();
  const matchingStaff = normalizedStaffSearch
    ? staff.filter(person => `${person.staff_code || ''} ${person.id || ''} ${person.username || ''} ${person.email || ''} ${person.name || ''} ${person.role || ''}`.toLowerCase().includes(normalizedStaffSearch))
    : staff;
  const keys = ['1','2','3','4','5','6','7','8','9','back','0','submit'];
  const setupRequired = requiresPinSetup(selectedStaff);
  const temporaryPinRequired = Boolean(selectedStaff?.temporary_pin_required || selectedStaff?.pin_status === 'TEMPORARY_RESET');
  const canSetupSelectedPin = setupRequired && selectedStaff?.id === currentUserId;
  const pinHeading = pinResetRequired || setupRequired && canSetupSelectedPin
    ? resetStep === 'confirm' ? 'Confirm New PIN' : 'Create New PIN'
    : temporaryPinRequired ? 'Enter Temporary PIN' : setupRequired ? 'Set 6-Digit PIN' : 'Enter PIN';
  const isCreatingPin = pinResetRequired || setupRequired;
  const keypadDisabled = isLoading || isSubmitting || !selectedStaff || (setupRequired && !canSetupSelectedPin && !pinResetRequired);
  const closeTerminalInfo = () => setShowTerminalInfo(false);
  const terminalInfoModal = showTerminalInfo && <AccessibleDialog title="Terminal Info" onClose={closeTerminalInfo} dismissOnBackdrop={false} className="max-w-md" panelClassName="rounded-2xl bg-[#1a2025] p-6 shadow-2xl">
    <div className="text-white">
      <div className="flex items-center justify-between gap-4"><p className="text-lg font-bold">Terminal Info</p><button type="button" onClick={closeTerminalInfo} aria-label="Close terminal information" className="min-h-11 min-w-11 rounded-lg p-2 hover:bg-white/10"><X size={20}/></button></div>
      <dl className="mt-4 space-y-3">{[
        ['Company', terminalContext?.companyName], ['Branch', terminalContext?.branchName || terminalContext?.branchCode],
        ['Terminal', terminalContext?.terminalName], ['Terminal type', terminalContext?.terminalType], ['Terminal ID', terminalContext?.terminalId], ['Terminal code', terminalContext?.terminalCode],
        ['Network', isOnline ? 'Online' : 'Offline'],
        ['Terminal authentication', terminalContext?.ok === true ? 'Verified when loaded' : terminalContext?.ok === false ? 'Unavailable — register or sign in again' : 'Not verified'],
        ['Application version', APP_VERSION], ['Synchronisation', 'Not available'],
      ].map(([label, value]) => <div key={label} className="flex justify-between gap-5 border-b border-white/10 pb-3 text-sm"><dt className="text-slate-400">{label}</dt><dd className="max-w-[65%] break-words text-right">{value || 'Not available'}</dd></div>)}</dl>
      <p className="mt-4 text-xs text-slate-400">Network connectivity does not confirm authentication service availability. Access is checked on sign-in.</p>
      <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
        <h3 className="text-sm font-bold text-white">Administration</h3>
        <p className="mt-2 text-xs leading-5 text-slate-400">Terminal sign-out, unbind, revoke and replacement are available only to authorised administrators in Admin → Branches → Terminals.</p>
        {onSetUpTerminal && terminalContext?.ok === true && !selectedStaff && !setupComplete && (
          <button type="button" onClick={onSetUpTerminal} className="mt-3 min-h-11 w-full rounded-lg border border-white/20 px-3 text-sm font-bold text-white hover:border-[#ffca28]">Set up terminal again</button>
        )}
      </div>
    </div>
  </AccessibleDialog>;
  const returnToSignIn = async () => {
    if (setupExitLock.current) return;
    setupExitLock.current = true;
    setSetupExitPending(true);
    setSetupExitError('');
    try {
      const result = await onSetupComplete?.();
      if (!onSetupComplete || result?.error) setSetupExitError('Unable to return to staff sign-in. Check the connection and try again.');
    } catch {
      setSetupExitError('Unable to return to staff sign-in. Check the connection and try again.');
    } finally {
      setupExitLock.current = false;
      setSetupExitPending(false);
    }
  };
  if (setupComplete) return <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080a0c] p-3 text-white sm:p-5">
    <section className="flex min-h-[430px] w-full max-w-[520px] flex-col rounded-2xl border border-white/15 bg-[#10171c] shadow-2xl">
      <header className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <button type="button" onClick={() => void returnToSignIn()} disabled={setupExitPending} className="flex min-h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-xs font-semibold text-slate-200 hover:border-white/40 disabled:opacity-50"><ArrowLeft size={16}/>Back to staff</button>
        <button type="button" onClick={openTerminalInfo} aria-label="Terminal info" className="rounded-lg px-2 py-1 text-right text-xs text-slate-300 hover:bg-white/[0.06]"><span className="block font-semibold text-white">{terminalContext?.terminalName || terminalContext?.terminalCode || 'Terminal'} <i className={'ml-1 inline-block h-2 w-2 rounded-full ' + (isOnline ? 'bg-emerald-400' : 'bg-red-400')}/>{isOnline ? ' Online' : ' Offline'}</span><span className="mt-1 block text-[11px]">{terminalContext?.branchName || terminalContext?.branchCode || 'Branch'}</span></button>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-6 pb-8 pt-7 text-center sm:px-10">
        <div aria-hidden="true" className="flex h-24 w-24 items-center justify-center rounded-full border-[3px] border-emerald-500/40 bg-emerald-500/10 shadow-[0_0_45px_rgba(16,185,129,0.12)]"><Check size={51} strokeWidth={2.2} className="text-emerald-400"/></div>
        <h1 className="mt-6 text-2xl font-bold">PIN Set Successfully</h1>
        <p className="mt-3 text-sm text-slate-400">You can now sign in with your PIN.</p>
        {setupExitError && <p role="alert" className="mt-5 w-full rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-sm text-red-100">{setupExitError}</p>}
        <button type="button" onClick={() => void returnToSignIn()} disabled={setupExitPending} className="mt-8 flex min-h-14 w-full items-center justify-between rounded-xl bg-[#ffca28] px-5 font-black text-slate-950 hover:bg-[#ffd74d] disabled:opacity-60"><span className="flex-1 text-center">{setupExitPending ? 'Returning to sign-in…' : 'Go to Sign In'}</span><ArrowRight size={20}/></button>
      </main>
    </section>
    {terminalInfoModal}
  </div>;
  if (!selectedStaff) return <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080a0c] p-3 text-white sm:p-5">
    <section className="grid h-full max-h-[760px] w-full max-w-[1040px] grid-cols-1 overflow-hidden rounded-[26px] border border-white/15 bg-[#0c1216] shadow-2xl md:grid-cols-[minmax(250px,0.82fr)_minmax(0,1.42fr)]">
      <aside className="staff-selection-brand relative flex min-h-[190px] flex-col justify-between overflow-hidden border-b border-white/10 p-5 md:min-h-0 md:border-b-0 md:border-r md:p-8">
        <div className="relative z-10 flex items-center gap-3 md:block">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#ffca28] text-slate-950 md:h-16 md:w-16"><UtensilsCrossed size={29}/></span>
          <div className="min-w-0 md:mt-4"><h1 className="truncate text-lg font-black text-[#ffca28]">{terminalContext?.companyName || 'Restaurant POS'}</h1><p className="text-xs text-slate-300">Restaurant POS</p></div>
        </div>
        <div className="relative z-10 hidden md:block">
          <time className="block text-3xl font-black" dateTime={time.toISOString()}>{time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
          <p className="mt-1 text-sm text-slate-300">{time.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
        </div>
        <button type="button" onClick={openTerminalInfo} className="relative z-10 hidden rounded-2xl border border-white/15 bg-[#10171c]/90 p-4 text-left transition hover:border-[#ffca28]/60 md:block" aria-label="Terminal info">
          <span className="flex items-center gap-2 text-xs font-black">{terminalContext?.terminalName || terminalContext?.terminalCode || 'Terminal'} <i className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`}/>{isOnline ? 'Online' : 'Offline'}</span>
          <span className="mt-1 block text-xs text-slate-400">{terminalContext?.branchName || terminalContext?.branchCode || 'Branch'} · {APP_VERSION}</span>
        </button>
      </aside>
      <main className="flex min-h-0 min-w-0 flex-col p-5 sm:p-7 md:p-8">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-2xl font-black">Select Staff</h2><p className="mt-1 text-sm text-slate-400">Choose your name to continue.</p></div><button type="button" onClick={openTerminalInfo} className="flex min-h-10 items-center gap-2 rounded-full border border-white/15 px-3 text-xs font-semibold text-slate-300 md:hidden"><Info size={14}/>Terminal info</button></div>
        <div className="relative mt-5"><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input aria-label="Employee ID or staff name" value={staffSearch} onChange={event => setStaffSearch(event.target.value)} placeholder="Search by name or ID" className="min-h-12 w-full rounded-xl border border-white/10 bg-[#182127] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-slate-400 focus:border-[#ffca28]"/></div>
        {isLoading ? <p role="status" className="mt-5 rounded-xl bg-white/[0.03] p-5 text-center text-sm text-slate-400">Loading staff…</p> : error && !staff.length ? <div role="alert" className="mt-5 rounded-xl border border-red-400/30 bg-red-500/10 p-5 text-center text-sm text-red-200"><p>{error}</p><button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-[#ffca28] px-4 py-2 font-bold text-slate-950">Retry</button></div> : matchingStaff.length ? <div className="mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">{matchingStaff.map(person => <button key={person.id} type="button" disabled={isSubmitting} onClick={() => onSelect(person)} className="flex min-h-[68px] w-full touch-manipulation items-center gap-3 rounded-xl border border-white/[0.07] bg-[#151d23] px-4 py-3 text-left transition hover:border-[#ffca28]/70 hover:bg-[#20251f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffca28] disabled:opacity-50"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-600 text-sm font-black text-white">{(person.name || '?').trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase()}</span><span className="min-w-0 flex-1"><strong className="block truncate text-base">{person.name}</strong><span className="mt-1 block text-xs capitalize text-slate-400">{person.role?.toLowerCase() || 'staff'}{person.staff_code && <> · ID: {person.staff_code}</>}</span></span><ArrowRight size={19} className="shrink-0 text-slate-400"/></button>)}</div> : <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-slate-400"><p>{normalizedStaffSearch ? 'No staff match your search.' : 'No staff are available on this terminal.'}</p>{canConfigurePins && !staff.length && <button type="button" onClick={onConfigurePins} className="mt-4 rounded-lg bg-[#ffca28] px-4 py-2 font-bold text-slate-950">Configure staff PINs</button>}</div>}
        <footer className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-400">Select your name to enter your private PIN.</footer>
      </main>
    </section>
    {terminalInfoModal}
  </div>;
  return <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#080a0c] p-3 text-white sm:p-5">
    <section className={'flex w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#10171c] shadow-2xl ' + (isCreatingPin ? 'max-w-[860px]' : 'max-w-[520px]')}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <button type="button" onClick={onCancel} disabled={isSubmitting} aria-label="Back to staff selection" className="flex min-h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-xs font-semibold text-slate-200 hover:border-white/40 disabled:opacity-50"><ArrowLeft size={16}/>Back to staff</button>
        <button type="button" onClick={openTerminalInfo} aria-label="Terminal info" className="rounded-lg px-2 py-1 text-right text-xs text-slate-300 hover:bg-white/[0.06]">
          <span className="block font-semibold text-white">{terminalContext?.terminalName || terminalContext?.terminalCode || 'Terminal'} <i className={'ml-1 inline-block h-2 w-2 rounded-full ' + (isOnline ? 'bg-emerald-400' : 'bg-red-400')}/>{isOnline ? ' Online' : ' Offline'}</span>
          <span className="mt-1 block text-[11px]">{terminalContext?.branchName || terminalContext?.branchCode || 'Branch'}</span>
        </button>
      </header>
      <div className="mx-auto mt-4 flex max-w-full items-center gap-3 px-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ffca28] text-base font-bold text-slate-950">{(selectedStaff.name || '?').trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase()}</span>
        <div className="min-w-0"><strong className="block truncate text-base font-bold">{selectedStaff.name}</strong><p className="mt-1 text-xs capitalize text-slate-400">{selectedStaff.role?.toLowerCase() || 'staff'}{selectedStaff.staff_code && <> · ID: {selectedStaff.staff_code}</>}</p></div>
      </div>
      <main ref={pinPanel} className={'grid min-h-0 gap-5 overflow-y-auto px-5 pb-5 pt-6 sm:px-8 ' + (isCreatingPin ? 'md:grid-cols-[minmax(0,1fr)_minmax(190px,0.7fr)] md:items-center' : '')}>
        <div className="mx-auto flex w-full max-w-[330px] min-w-0 flex-col items-center">
          <h2 ref={pinTitle} tabIndex={-1} className="text-center text-lg font-bold outline-none">{pinHeading}</h2>
          {!invalidPin && <p className="mt-1 text-center text-xs leading-5 text-slate-400">{pinResetRequired ? 'Create a private 6-digit PIN to continue.' : temporaryPinRequired ? 'Enter the temporary PIN issued by your administrator.' : isCreatingPin ? 'Create a 6-digit PIN to sign in on this terminal.' : 'Enter your 6-digit PIN.'}</p>}
          {temporaryPinRequired && <div role="status" className="mt-4 w-full rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-left text-amber-100"><strong className="block text-sm">{pinResetRequired ? 'Temporary PIN accepted' : 'PIN reset requested'}</strong><p className="mt-1 text-xs leading-5">{pinResetRequired ? 'Temporary PIN accepted. Create and confirm a new permanent six-digit PIN.' : 'An administrator reset this PIN. Enter the temporary 6-digit PIN provided by your administrator.'}</p></div>}
          {setupRequired && !canSetupSelectedPin && !pinResetRequired && <p role="status" className="mt-4 w-full rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">This staff member has no temporary PIN. In Admin, open Staff records and choose Reset POS PIN. Then enter the issued temporary PIN here.</p>}
          {invalidPin && <div role="alert" className="mt-4 flex w-full items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-left text-red-100"><span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-500 text-lg font-bold text-white">!</span><div><strong className="block text-sm font-bold">Incorrect PIN</strong><span className="mt-0.5 block text-xs text-red-100/80">PIN cleared. Please try again.</span></div></div>}
          <div aria-label={pin.length + ' of 6 PIN digits entered'} className="my-5 flex justify-center gap-3">
            {[0,1,2,3,4,5].map(index => <i key={index} className={'h-3.5 w-3.5 rounded-full border ' + (invalidPin ? 'border-red-400 bg-transparent' : index < pin.length ? 'border-[#ffca28] bg-[#ffca28]' : 'border-slate-500 bg-transparent')}/>)}
          </div>
          {messageOpen && <PosMessageDialog title="Unable to continue" message={message} error onClose={() => setMessageDismissed(true)} />}
          <div className="grid w-full grid-cols-3 gap-2.5">
            {keys.map(key => <button key={key} type="button" aria-label={key === 'back' ? 'Delete last PIN digit' : key === 'submit' ? (isCreatingPin ? resetStep === 'confirm' ? 'Save PIN' : 'Continue' : 'Sign In') : 'Enter ' + key} disabled={keypadDisabled || (key === 'submit' && pin.length !== 6)} onClick={() => void press(key)} className={'flex min-h-14 touch-manipulation items-center justify-center rounded-lg text-lg font-semibold transition active:scale-[0.98] disabled:bg-[#252c32] disabled:text-slate-400 ' + (key === 'submit' ? 'bg-[#ffca28] text-slate-950 hover:brightness-110' : 'bg-[#202830] text-white hover:bg-[#2d3740]')}>{key === 'back' ? <Delete size={20}/> : key === 'submit' ? <ArrowRight size={21}/> : key}</button>)}
          </div>
          <p role="status" className="mt-3 text-center text-xs text-slate-400">{isSubmitting ? 'Please wait…' : isCreatingPin && resetStep === 'confirm' ? 'Confirm your new PIN, then continue.' : 'Enter six digits, then press the arrow.'}</p>
          <div className="mt-2 flex w-full items-center justify-between gap-3 text-xs text-slate-300"><span>Forgot your PIN? Ask your manager.</span><button type="button" onClick={() => void press('clear')} disabled={keypadDisabled || !pin.length} className="min-h-11 rounded-lg border border-white/15 px-3 disabled:text-slate-500">Clear PIN</button></div>
          {canSkip && <div className="mt-4 w-full rounded-xl border border-white/10 p-3 text-center"><p className="text-xs text-slate-400">Need to enter the POS without selecting a staff PIN?</p><button type="button" onClick={onSkip} disabled={isSubmitting} className="mt-2 min-h-11 w-full rounded-lg border border-[#ffca28] text-sm font-bold text-[#ffca28] disabled:opacity-50">Continue without PIN</button></div>}
        </div>
        {isCreatingPin && <aside aria-label="PIN requirements" className="rounded-2xl border border-white/10 bg-[#151e24] p-5 md:ml-auto md:w-full md:max-w-[240px]"><ShieldCheck size={28} className="mx-auto text-white"/><h3 className="mt-3 text-center text-sm font-bold">PIN Requirements</h3><ul className="mt-5 space-y-4 text-xs text-slate-200">{['Exactly 6 digits', 'Numbers only (0–9)', 'No sequences (e.g. 123456)', 'No repeated digits (e.g. 111111)', 'Keep your PIN confidential'].map(item => <li key={item} className="flex items-start gap-2"><CheckCircle2 size={16} className="shrink-0 text-[#ffca28]"/>{item}</li>)}</ul></aside>}
      </main>
      {terminalInfoModal}
    </section>
  </div>;
}
