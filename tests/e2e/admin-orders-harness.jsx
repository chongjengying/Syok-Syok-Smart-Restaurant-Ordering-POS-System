import React from 'react';
import { createRoot } from 'react-dom/client';
import AdminOrders from '../../src/components/admin/AdminOrders';
import { useAdminOperations } from '../../src/hooks/useAdminOperations';
import '../../src/index.css';
import '../../src/components/admin/adminWorkspace.css';

function OperationsProbe({ kind }) {
  const state = useAdminOperations(kind);
  return <><input aria-label="Probe search" value={state.search} onChange={event => state.setSearch(event.target.value)}/>
    <output aria-label="Operations snapshot">{JSON.stringify({ rows: state.rows, total: state.total, loading: state.isLoading, error: state.error })}</output></>;
}
const probe = new URLSearchParams(location.search).get('probe');
createRoot(document.getElementById('root')).render(
  <div className="admin-workspace" style={{ display: 'block', height: '100vh', overflow: 'auto' }}>
    <main className="admin-content">{probe ? <OperationsProbe kind={probe}/> : <AdminOrders canManage={!location.search.includes('readOnly')}/>}</main>
  </div>,
);
