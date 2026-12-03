import React from 'react';
import { createRoot } from 'react-dom/client';
import InventoryManagementPage from '../../src/pages/admin/InventoryManagementPage';
import '../../src/index.css';
createRoot(document.getElementById('root')).render(<main className="p-4"><InventoryManagementPage canManage={!location.search.includes('readOnly')} /></main>);
