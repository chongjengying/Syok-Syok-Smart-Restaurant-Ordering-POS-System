import React from 'react';
import { createRoot } from 'react-dom/client';
import SetupNextSteps from '../../src/components/admin/SetupNextSteps';

createRoot(document.getElementById('root')).render(<SetupNextSteps canOpen={() => true} onNavigate={(route, filters) => { document.body.dataset.route = route; document.body.dataset.branch = filters?.branchId || ''; document.body.dataset.terminal = filters?.terminalId || ''; }} />);
