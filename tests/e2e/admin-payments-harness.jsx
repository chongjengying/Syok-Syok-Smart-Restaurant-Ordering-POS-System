import React from 'react';
import { createRoot } from 'react-dom/client';
import AdminPayments from '../../src/components/admin/AdminPayments';
import '../../src/index.css';
createRoot(document.getElementById('root')).render(<main className="p-4"><AdminPayments canRefund={!location.search.includes('readOnly')} /></main>);
