import { useCallback, useEffect, useState } from 'react';
import { fetchCompanySetupProgress } from '../../repositories/organization.repository';
import { COMPANY_SETUP_STEPS } from '../companySetupSteps';

const groups = [
  { ...COMPANY_SETUP_STEPS[2], key: 'menu', criteria: 'Add an available, priced menu item in an active category.', links: [['Categories', 'categories'], ['Menu items', 'products']] },
  { ...COMPANY_SETUP_STEPS[3], key: 'checkout', criteria: 'Save branch payment and receipt settings, with at least one payment method enabled.', links: [['Payment methods', 'payment-providers'], ['Preferences', 'system-administration'], ['Branch settings', 'branches'], ['Tables', 'tables']] },
  { ...COMPANY_SETUP_STEPS[4], key: 'staff', criteria: 'Add an active staff member with a role, branch access and a POS PIN. Email invitations are not yet available.', links: [['Staff records', 'users'], ['Roles and permissions', 'roles']] },
  { ...COMPANY_SETUP_STEPS[5], key: 'activation', criteria: 'Automated readiness checks and activation are not yet available.', links: [['System health', 'system-health'], ['Terminals', 'terminals']] },
];

export default function SetupNextSteps({ canOpen, onNavigate }) {
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const result = await fetchCompanySetupProgress();
      if (result.error || !result.data) throw result.error || new Error('Setup progress unavailable');
      setProgress(result.data);
    } catch {
      setProgress(null);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <section aria-label="Continue restaurant setup" className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-black">Continue restaurant setup</h2>
      <p className="mt-1 text-sm text-slate-500">{progress?.branch_name ? `Progress for ${progress.branch_name}.` : 'Open each area to finish configuring your restaurant.'}</p></div>
      <button type="button" onClick={load} disabled={loading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50">Refresh progress</button></div>
    {loading && <p role="status" className="mt-3 text-sm text-slate-500">Checking saved setup…</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">Could not load setup progress. Refresh to try again.</p>}
    <div className="mt-4 grid gap-3 lg:grid-cols-2">{groups.map((group, index) => {
      const status = group.key === 'activation' ? 'Unavailable' : !progress || loading ? 'Not checked' : progress[group.key] ? 'Complete' : 'Incomplete';
      return <article key={group.key} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold">{index + 3}. {group.title}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === 'Complete' ? 'bg-emerald-50 text-emerald-700' : status === 'Incomplete' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{status}</span></div><p className="mt-1 text-sm text-slate-500">{group.description}</p><p className="mt-2 text-xs text-slate-500">{group.criteria}</p><div className="mt-3 flex flex-wrap gap-2">{group.links.filter(([, route]) => canOpen(route)).map(([label, route]) => <button key={route} type="button" onClick={() => onNavigate(route)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50">{label}</button>)}</div></article>;
    })}</div>
  </section>;
}
