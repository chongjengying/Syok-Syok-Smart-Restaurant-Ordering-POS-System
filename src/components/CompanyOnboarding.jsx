import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, Check, CheckCircle2, LogOut } from 'lucide-react';
import { createOnboardingCompany, updateOnboardingCompany, completeOnboardingBranch, fetchCompanyOnboardingDraft, fetchCompanyOnboardingStatus, saveCompanyOnboardingDraft } from '../features/auth/authRepository';
import { COMPANY_SETUP_STEPS } from './companySetupSteps';

const inputClass = 'mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200';
const region = { Malaysia: ['MYR', 'Asia/Kuala_Lumpur'], Singapore: ['SGD', 'Asia/Singapore'], Thailand: ['THB', 'Asia/Bangkok'] };
const defaults = { companyName: '', companyCode: '', businessType: 'FOOD_BEVERAGE', country: 'Malaysia', registrationNo: '', branchName: '', branchCode: '', branchAddress: '', branchTimezone: '', branchCurrency: '', operatingHours: '', taxEnabled: 'false', taxName: 'Tax', taxRate: '0', taxMode: 'EXCLUSIVE' };
const weekdays = [['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday'], ['Sun', 'Sunday']];
const emptySchedule = () => weekdays.map(() => ({ closed: false, open: '', close: '' }));
const validTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const parseSchedule = (text) => {
  const daily = /^daily\s+(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})$/i.exec(text?.trim() || '');
  if (daily && validTime(daily[1]) && validTime(daily[2])) return weekdays.map(() => ({ closed: false, open: daily[1], close: daily[2] }));
  const parts = (text || '').split(';').map(part => part.trim());
  if (parts.length !== weekdays.length) return null;
  const result = parts.map((part, index) => {
    const match = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (closed|\d{2}:\d{2}-\d{2}:\d{2})$/i.exec(part);
    if (!match || match[1].toLowerCase() !== weekdays[index][0].toLowerCase()) return null;
    if (match[2].toLowerCase() === 'closed') return { closed: true, open: '', close: '' };
    const [open, close] = match[2].split('-');
    return validTime(open) && validTime(close) ? { closed: false, open, close } : null;
  });
  return result.every(Boolean) ? result : null;
};
const formatSchedule = (schedule) => schedule.every(day => day.closed || (validTime(day.open) && validTime(day.close)))
  ? schedule.map((day, index) => `${weekdays[index][0]} ${day.closed ? 'closed' : `${day.open}-${day.close}`}`).join('; ') : '';
const isOnboardingUnavailable = (error) => String(error?.message || '').includes('ONBOARDING_NOT_AVAILABLE');
async function redirectIfCompleted(error) {
  if (!isOnboardingUnavailable(error)) return false;
  const result = await fetchCompanyOnboardingStatus();
  if (result.error || result.data !== 'COMPLETE') return false;
  window.location.replace('/admin#admin/dashboard');
  return true;
}
const saveErrorMessage = (error) => {
  if (isOnboardingUnavailable(error)) return 'Your setup session is no longer available. Sign out and sign in again to continue.';
  if (String(error?.message || '').includes('INVALID_DRAFT')) return 'Some setup details could not be saved. Check their length and try again.';
  return 'Could not save your progress. Check your connection and try again.';
};

export default function CompanyOnboarding({ onSignOut, stage }) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState(defaults);
  const [schedule, setSchedule] = useState(emptySchedule);
  const [companyCreated, setCompanyCreated] = useState(stage === 'BRANCH_PENDING');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(false);
    fetchCompanyOnboardingDraft().then(async ({ data, error: fetchError }) => {
      if (!active) return;
      if (fetchError) {
        if (await redirectIfCompleted(fetchError)) return;
        if (active) { setLoadError(true); setLoading(false); }
        return;
      }
      const draft = { ...defaults, ...data };
      const regional = region[draft.country] || region.Malaysia;
      draft.branchCurrency ||= regional[0]; draft.branchTimezone ||= regional[1];
      setValues(draft);
      setSchedule(parseSchedule(draft.operatingHours) || emptySchedule());
      if (stage === 'BRANCH_PENDING') setStep(draft.branchName && draft.branchCode && draft.branchAddress && draft.operatingHours ? 2 : 1);
      setLoading(false);
    }).catch(() => { if (active) { setLoadError(true); setLoading(false); } });
    return () => { active = false; };
  }, [loadAttempt, stage]);
  const update = (key, value) => { setValues(current => ({ ...current, [key]: value })); setError(''); };
  const updateSchedule = (index, change) => {
    const nextSchedule = schedule.map((day, dayIndex) => dayIndex === index ? { ...day, ...change } : day);
    setSchedule(nextSchedule);
    update('operatingHours', formatSchedule(nextSchedule));
  };
  const validate = () => {
    const name = step === 0 ? values.companyName : values.branchName;
    const code = step === 0 ? values.companyCode : values.branchCode;
    if (!name.trim() || name.trim().length > 120) return 'Enter a name of up to 120 characters.';
    if (!/^[A-Za-z0-9_-]{2,30}$/.test(code.trim())) return 'Code must contain 2–30 letters, numbers, underscores or hyphens.';
    if (step === 1 && (!values.branchAddress.trim() || !values.operatingHours.trim())) return 'Enter the branch address and operating hours.';
    if (step === 1 && (!/^(\d{1,3})(\.\d{1,4})?$/.test(values.taxRate) || Number(values.taxRate) > 100 || (values.taxEnabled === 'false' && Number(values.taxRate) !== 0) || !values.taxName.trim())) return 'Enter a valid tax name and rate between 0 and 100.';
    return '';
  };
  const next = async (event) => {
    event.preventDefault();
    if (lock.current) return;
    if (step < 2) {
      const problem = validate();
      if (problem) { setError(problem); return; }
      lock.current = true; setBusy(true); setError('');
      try {
        const saved = await saveCompanyOnboardingDraft(values);
        if (saved.error) {
          if (await redirectIfCompleted(saved.error)) return;
          setError(saveErrorMessage(saved.error)); return;
        }
        if (step === 0) {
          const created = await (companyCreated ? updateOnboardingCompany(values) : createOnboardingCompany(values));
          if (created.error) { if (await redirectIfCompleted(created.error)) return; setError(created.error.message?.includes('COMPANY_CODE_EXISTS') ? 'This company code is already in use. Choose another.' : created.error.message?.includes('COMPANY_COUNTRY_CHANGE_BLOCKED') ? 'Country cannot be changed after branches or tax registration are configured.' : isOnboardingUnavailable(created.error) ? saveErrorMessage(created.error) : 'Company details could not be saved. Check your details and try again.'); return; }
          setCompanyCreated(true);
        }
        setStep(step + 1);
      } catch {
        setError('Could not save your progress. Check your connection and try again.');
      } finally { lock.current = false; setBusy(false); }
      return;
    }
    lock.current = true; setBusy(true); setError('');
    try {
      const result = await completeOnboardingBranch(values);
      if (result.error) {
        if (await redirectIfCompleted(result.error)) return;
        const message = result.error.message || '';
        setError(message.includes('BRANCH_CODE_EXISTS') ? 'This branch code is already in use. Go back and choose another.' : message.includes('ONBOARDING_NOT_AVAILABLE') ? 'Your setup session is unavailable. Sign in again to continue.' : 'Branch setup could not be completed. Check your connection and try again.');
        return;
      }
      window.location.assign('/admin#admin/dashboard');
    } catch {
      setError('Company setup could not be completed. Check your connection and try again.');
    } finally { lock.current = false; setBusy(false); }
  };
  return <main className="h-full w-full overflow-auto bg-slate-100 text-slate-900">
    <div className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
      <div className="mb-8 flex items-center justify-between gap-4"><div className="flex items-center gap-3"><span className="rounded-xl bg-slate-950 p-3 text-white"><Building2 size={22} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Restaurant POS</p><h1 className="text-xl font-black">Set up your company</h1></div></div><button type="button" onClick={onSignOut} className="flex items-center gap-2 text-sm font-semibold text-slate-600"><LogOut size={16} /> Sign out</button></div>
      {loading ? <p role="status" className="rounded-xl bg-white p-6 text-sm text-slate-600">Loading your saved setup…</p> : loadError ? <div role="alert" className="rounded-xl bg-white p-6 text-sm text-red-700">Could not load your saved setup. <button type="button" className="font-bold underline" onClick={() => setLoadAttempt(value => value + 1)}>Try again</button></div> : <>
      <div className="mb-6 overflow-x-auto pb-2">
        <ol className="flex min-w-[960px] flex-row items-stretch" aria-label="Setup progress">
          {COMPANY_SETUP_STEPS.map((item, index) => {
            const current = Math.min(step, 1);
            const isCurrent = index === current;
            const isComplete = index < current;
            return <li key={item.title} aria-current={isCurrent ? 'step' : undefined} className="flex min-w-0 flex-1 items-center">
              <div className={`flex min-h-20 w-full items-start gap-2 rounded-xl border px-3 py-3 ${isCurrent ? 'border-slate-950 bg-slate-950 text-white' : isComplete ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-600'}`}>
                <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isCurrent ? 'bg-white text-slate-950' : isComplete ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{isComplete ? <Check size={15} /> : index + 1}</span>
                <div><span className="text-xs font-bold">{item.title}</span><p className={`mt-1 text-xs ${isCurrent ? 'text-slate-300' : isComplete ? 'text-emerald-700' : 'text-slate-500'}`}>{item.description}</p><span className="sr-only">{isCurrent ? 'Current step' : isComplete ? 'Completed' : 'Upcoming'}</span></div>
              </div>
              {index < COMPANY_SETUP_STEPS.length - 1 && <span aria-hidden="true" className="flex w-6 shrink-0 items-center justify-center text-slate-400"><ArrowRight size={16} /></span>}
            </li>;
          })}
        </ol>
      </div>
      <form onSubmit={next} className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {step === 0 && <><h2 className="text-xl font-bold">Company details</h2><p className="mt-2 text-sm text-slate-500">Create your company. Your account will be assigned as its owner.</p><div className="mt-6 grid gap-5"><label className="text-sm font-semibold">Company name<input className={inputClass} value={values.companyName} onChange={e => update('companyName', e.target.value)} maxLength={120} required /></label><label className="text-sm font-semibold">Company code<input className={inputClass} value={values.companyCode} onChange={e => update('companyCode', e.target.value.toUpperCase())} maxLength={30} required /><span className="mt-1 block text-xs font-normal text-slate-500">Unique across the system, for example SUNRISE.</span></label><label className="text-sm font-semibold">Business type<select className={inputClass} value={values.businessType} onChange={e => update('businessType', e.target.value)}><option value="FOOD_BEVERAGE">Food &amp; beverage</option><option value="RETAIL">Retail</option><option value="SERVICES">Services</option></select></label><label className="text-sm font-semibold">Country<select className={inputClass} value={values.country} onChange={e => { const country = e.target.value; const [branchCurrency, branchTimezone] = region[country]; setValues(current => ({ ...current, country, branchCurrency, branchTimezone })); setError(''); }}><option>Malaysia</option><option>Singapore</option><option>Thailand</option></select></label><label className="text-sm font-semibold">Business registration number <span className="font-normal text-slate-500">(optional)</span><input className={inputClass} value={values.registrationNo} onChange={e => update('registrationNo', e.target.value)} maxLength={120} /></label></div></>}
        {step === 1 && <><h2 className="text-xl font-bold">Your first branch</h2><p className="mt-2 text-sm text-slate-500">Your company is created. Enter the details for its first outlet.</p><div className="mt-6 grid gap-5"><label className="text-sm font-semibold">Branch name<input className={inputClass} value={values.branchName} onChange={e => update('branchName', e.target.value)} maxLength={120} required /></label><label className="text-sm font-semibold">Branch code<input className={inputClass} value={values.branchCode} onChange={e => update('branchCode', e.target.value.toUpperCase())} maxLength={30} required /></label><label className="text-sm font-semibold">Branch address<textarea className={inputClass} value={values.branchAddress} onChange={e => update('branchAddress', e.target.value)} maxLength={500} required /></label><label className="text-sm font-semibold">Timezone<select className={inputClass} value={values.branchTimezone} onChange={e => update('branchTimezone', e.target.value)}>{['Asia/Kuala_Lumpur', 'Asia/Singapore', 'Asia/Bangkok'].map(zone => <option key={zone}>{zone}</option>)}</select></label><label className="text-sm font-semibold">Currency<input className={inputClass} value={values.branchCurrency} readOnly /><span className="mt-1 block text-xs font-normal text-slate-500">Inherited from the company country.</span></label><fieldset className="space-y-3"><legend className="text-sm font-semibold">Operating hours and rest days</legend><p className="text-xs text-slate-500">Choose hours for each day or mark it as a rest day. A closing time earlier than the opening time means the next day.</p>{values.operatingHours && !parseSchedule(values.operatingHours) && <p className="text-xs text-slate-600">Previously saved: {values.operatingHours}. Change the schedule below to replace it.</p>}<div className="space-y-2">{weekdays.map(([short, day], index) => <div key={short} className="rounded-lg border border-slate-200 p-3"><div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold">{day}</span><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" aria-label={`${day} rest day`} checked={schedule[index].closed} onChange={e => updateSchedule(index, { closed: e.target.checked })} />Rest day</label></div>{!schedule[index].closed && <div className="mt-2 grid grid-cols-2 gap-3"><label className="text-xs text-slate-600">Opening time<input type="time" aria-label={`${day} opening time`} className={inputClass} value={schedule[index].open} onChange={e => updateSchedule(index, { open: e.target.value })} required={!values.operatingHours} /></label><label className="text-xs text-slate-600">Closing time<input type="time" aria-label={`${day} closing time`} className={inputClass} value={schedule[index].close} onChange={e => updateSchedule(index, { close: e.target.value })} required={!values.operatingHours} /></label></div>}</div>)}</div><button type="button" disabled={schedule[0].closed || !validTime(schedule[0].open) || !validTime(schedule[0].close)} onClick={() => { const nextSchedule = schedule.map(day => day.closed ? day : { ...day, open: schedule[0].open, close: schedule[0].close }); setSchedule(nextSchedule); update('operatingHours', formatSchedule(nextSchedule)); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50">Apply Monday hours to open days</button></fieldset><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={values.taxEnabled === 'true'} onChange={e => setValues(current => ({ ...current, taxEnabled: e.target.checked ? 'true' : 'false', taxRate: e.target.checked ? current.taxRate : '0' }))} />Enable tax</label><label className="text-sm font-semibold">Tax name<input className={inputClass} value={values.taxName} onChange={e => update('taxName', e.target.value)} maxLength={80} required /></label><label className="text-sm font-semibold">Tax rate (%)<input className={inputClass} type="number" min="0" max="100" step="0.0001" disabled={values.taxEnabled !== 'true'} value={values.taxRate} onChange={e => update('taxRate', e.target.value)} required /></label><label className="text-sm font-semibold">Tax calculation<select className={inputClass} value={values.taxMode} onChange={e => update('taxMode', e.target.value)}><option value="EXCLUSIVE">Added to prices</option><option value="INCLUSIVE">Included in prices</option></select></label></div></>}
        {step === 2 && <><h2 className="text-xl font-bold">Review your setup</h2><p className="mt-2 text-sm text-slate-500">Check the first branch before finishing setup.</p><dl className="mt-6 grid gap-4 rounded-lg bg-slate-50 p-5 text-sm">{[['Company', values.companyName], ['Company code', values.companyCode], ['Business type', values.businessType], ['Country', values.country], ['Registration number', values.registrationNo || 'Not provided'], ['First branch', values.branchName], ['Branch code', values.branchCode], ['Address', values.branchAddress], ['Timezone', values.branchTimezone], ['Currency', values.branchCurrency], ['Operating hours', values.operatingHours], ['Tax', values.taxEnabled === 'true' ? `${values.taxName} ${values.taxRate}% (${values.taxMode.toLowerCase()})` : 'Disabled']].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl><p className="mt-4 flex gap-2 text-sm text-slate-600"><CheckCircle2 size={18} className="shrink-0" /> You can configure staff, terminals and payments after setup.</p></>}
        {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <p className="mt-5 text-xs text-slate-500">Progress is saved when you continue. You can sign out and finish later.</p>
        <div className="mt-8 flex justify-between gap-3">{step > 0 ? <button type="button" disabled={busy} onClick={() => { setError(''); setStep(step - 1); }} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold">Back</button> : <span /> }<button disabled={busy} type="submit" className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : step === 2 ? 'Create branch' : step === 0 ? companyCreated ? 'Save and continue' : 'Create company' : 'Continue'}</button></div>
      </form>
      </>}
    </div>
  </main>;
}
