import { createRoot } from 'react-dom/client';
import TerminalManagement from '../../src/components/admin/TerminalManagement';
import '../../src/index.css';

const branchId = new URLSearchParams(window.location.search).get('branchId') || '';
createRoot(document.getElementById('root')).render(
  <TerminalManagement branchId={branchId} permissions={['terminal.view', 'terminal.update', 'terminal.deactivate']} />,
);
