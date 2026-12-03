import React from 'react';
import { createRoot } from 'react-dom/client';
import StaffDetailPage from '../../src/components/admin/StaffDetailPage';

createRoot(document.getElementById('root')).render(<StaffDetailPage staffId="staff-a" canEdit canAssignRole onBack={() => {}} onEdit={() => {}} onResetPin={() => {}} onDeactivate={() => {}} onReactivate={() => {}} />);
