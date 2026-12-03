import React from 'react';
import { createRoot } from 'react-dom/client';
import { useAdminDashboard } from '../../src/hooks/useAdminDashboard';
import AdminDashboard from '../../src/components/admin/AdminDashboard';
import '../../src/index.css';
import '../../src/components/admin/adminWorkspace.css';
function Harness() {
  const state = useAdminDashboard(); window.dashboardP0 = state;
  return <div className="admin-workspace" style={{ display:'block',height:'100vh',overflow:'auto' }}><main className="admin-content"><output aria-label="Dashboard query">{JSON.stringify({ filters:state.filters,loading:state.isLoading,data:state.data,filterOptions:state.filterOptions })}</output><AdminDashboard state={state}/></main></div>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
