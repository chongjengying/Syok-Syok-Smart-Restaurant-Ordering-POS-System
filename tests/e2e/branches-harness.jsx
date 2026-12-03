import React from 'react';
import { createRoot } from 'react-dom/client';
import OrganizationManagement from '../../src/components/admin/OrganizationManagement';
import '../../src/index.css';
createRoot(document.getElementById('root')).render(<main className="p-4"><OrganizationManagement mode="branch" permissions={['branch.view','branch.create','branch.update','branch.deactivate']}/></main>);
