import React from 'react';
import { createRoot } from 'react-dom/client';
import { useAdminDashboard } from '../../src/hooks/useAdminDashboard';
import AdminDashboard from '../../src/components/admin/AdminDashboard';
import ReportsScreen from '../../src/components/ReportsScreen';
import '../../src/index.css';
import '../../src/components/admin/adminWorkspace.css';
function Dashboard() {
  const state = useAdminDashboard();
  return <><output aria-label="Dashboard state">{JSON.stringify({ data: state.data, loading: state.isLoading, error: state.error })}</output><AdminDashboard state={state}/></>;
}
createRoot(document.getElementById('root')).render(
  <div className="admin-workspace" style={{ display: 'block', height: '100vh', overflow: 'auto' }}>
    <div className="admin-content">{location.search.includes('reports') ? <ReportsScreen embedded/> : <Dashboard/>}</div>
  </div>,
);
