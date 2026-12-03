import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBranchSetupProgress, fetchBranches } from '../../repositories/organization.repository';
import { COMPANY_SETUP_STEPS } from '../companySetupSteps';

const groups = [
  { ...COMPANY_SETUP_STEPS[2], key: 'menu', criteria: 'Add an available, priced menu item in an active category.', links: [['Categories', 'categories'], ['Menu items', 'products']] },
  { ...COMPANY_SETUP_STEPS[3], key: 'checkout', criteria: 'Save branch payment and receipt settings, with at least one payment method enabled.', links: [['Payment methods', 'payment-providers'], ['Branch settings', 'branches'], ['Tables', 'tables']] },
  { ...COMPANY_SETUP_STEPS[4], key: 'staff', criteria: 'Add an active staff member with a role, branch access and a POS PIN. Email invitations are not yet available.', links: [['Staff records', 'users'], ['Roles and permissions', 'roles']] },
];

export default function SetupNextSteps({ canOpen, onNavigate }) {
  const [branches, setBranches] = useState([]);
  const [branchLoadAttempt, setBranchLoadAttempt] = useState(0);
  const [branchId, setBranchId] = useState('');
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);

  const load = useCallback(async selectedBranch => {
    const request = ++generation.current;
    setLoading(true);
    setError(false);
    setProgress(null);
    try {
      const result = await fetchBranchSetupProgress(selectedBranch);
      if (request !== generation.current) return;
      if (result.error || !result.data) throw result.error || new Error('Setup progress unavailable');
      setProgress(result.data);
    } catch {
      if (request === generation.current) setError(true);
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    async function loadBranches() {
      try {
        const result = await fetchBranches();
        if (result.error) throw result.error;
        if (!active) return;
        const available = (result.data || []).filter(branch => branch.status === 'ACTIVE');
        setBranches(available);
        if (available.length) setBranchId(available[0].id);
        else setLoading(false);
      } catch {
        if (active) { setError(true); setLoading(false); }
      }
    }
    void loadBranches();
    return () => { active = false; invalidate(); };
  }, [branchLoadAttempt, invalidate]);

  useEffect(() => { if (branchId) void load(branchId); }, [branchId, load]);

  return <section aria-label="Continue restaurant setup" className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-black">Continue restaurant setup</h2>
        <p className="mt-1 text-sm text-slate-500">{progress?.branch_name ? `Progress for ${progress.branch_name}.` : 'Select a branch to review saved setup.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-semibold text-slate-600">Branch
          <select aria-label="Setup branch" value={branchId} onChange={event => { invalidate(); setProgress(null); setLoading(true); setBranchId(event.target.value); }} disabled={!branches.length} className="ml-2 rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.code} · {branch.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => branchId ? void load(branchId) : setBranchLoadAttempt(value => value + 1)} disabled={loading} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50">Refresh progress</button>
      </div>
    </div>
    {loading && <p role="status" className="mt-3 text-sm text-slate-500">Checking saved setup…</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">Could not load setup progress. Refresh to try again.</p>}
    {!loading && !error && !branches.length && <p className="mt-3 text-sm text-slate-500">No active accessible branches are available.</p>}
    <div className="mt-4 grid gap-3 lg:grid-cols-2">{groups.map(group => {
      const status = !progress || loading || progress[group.key] == null ? 'Not checked' : progress[group.key] ? 'Complete' : 'Incomplete';
      return <article key={group.key} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold">{group.title}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === 'Complete' ? 'bg-emerald-50 text-emerald-700' : status === 'Incomplete' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{status}</span></div><p className="mt-1 text-sm text-slate-500">{group.description}</p><p className="mt-2 text-xs text-slate-500">{group.criteria}</p><div className="mt-3 flex flex-wrap gap-2">{group.links.filter(([, route]) => canOpen(route)).map(([label, route]) => <button key={route} type="button" onClick={() => onNavigate(route, route === 'branches' ? { branchId } : {})} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50">{label}</button>)}</div></article>;
    })}
      <article className="rounded-xl border border-slate-200 p-4">
        <h3 className="font-bold">Terminals</h3>
        <p className="mt-1 text-sm text-slate-500">Registration and access status for this branch.</p>
        {progress?.terminal_access === false && <p className="mt-2 text-sm text-slate-600">Terminal access is required to view this branch’s devices.</p>}
        {progress && progress.terminal_access !== false && !progress.terminals?.length && <p className="mt-2 text-sm text-slate-600">No terminals registered for this branch.</p>}
        {progress?.terminals?.map(terminal => <div key={terminal.id} className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-semibold">{terminal.code} · {terminal.name}</p>
          <dl className="mt-2 space-y-1 text-slate-600">
            <div className="flex justify-between gap-3"><dt>Terminal status</dt><dd>{({ ACTIVE: 'Active', INACTIVE: 'Inactive', CREATED: 'Created', ARCHIVED: 'Archived', RETIRED: 'Retired' })[terminal.status] || terminal.status}</dd></div>
            <div className="flex justify-between gap-3"><dt>Device activation</dt><dd>{terminal.registration_status === 'REGISTERED' ? 'Registered' : terminal.registration_status === 'REVOKED' ? 'Revoked' : 'Not registered'}</dd></div>
            <div className="flex justify-between gap-3"><dt>Terminal access</dt><dd>{terminal.lock_status === 'UNLOCKED' ? 'Unlocked' : 'Locked'}</dd></div>
          </dl>
          {terminal.status === 'INACTIVE' && <p className="mt-2 text-xs text-slate-600">Enable this terminal before staff use it.</p>}
          {terminal.status === 'CREATED' && <p className="mt-2 text-xs text-slate-600">Complete this terminal’s activation in terminal management.</p>}
          {terminal.registration_status === 'UNREGISTERED' && <p className="mt-2 text-xs text-slate-600">Generate an activation code and enter it on the device.</p>}
          {terminal.registration_status === 'REVOKED' && <p className="mt-2 text-xs text-slate-600">Reactivate this terminal before binding a device.</p>}
          {terminal.lock_status === 'LOCKED' && <p className="mt-2 text-xs text-slate-600">Unlock the terminal before staff use it.</p>}
          {canOpen('terminals') && <button type="button" onClick={() => onNavigate('terminals', { branchId, terminalId: terminal.id })} className="mt-2 font-semibold text-slate-800 underline">Review {terminal.code}</button>}
        </div>)}
        {canOpen('terminals') && <button type="button" onClick={() => onNavigate('terminals', { branchId })} className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50">Manage terminals</button>}
      </article>
    </div>
  </section>;
}
