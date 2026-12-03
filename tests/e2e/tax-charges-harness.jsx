import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import BranchManagement from '../../src/components/admin/BranchManagement';
import SystemAdministrationPage from '../../src/pages/admin/SystemAdministrationPage';
import OrderTotals from '../../src/components/orders/OrderTotals';
import ThermalReceipt from '../../src/components/ThermalReceipt';
import '../../src/index.css';
const historical={id:'old',orderNumber:'ORD-HISTORY',items:[],subtotal:100,discount:10,tax:5.40,serviceCharge:9,total:104.40,taxMode:'EXCLUSIVE',taxName:'SST',currencyCode:'MYR',payments:[]};
if(location.search.includes('inclusive')) Object.assign(historical,{taxMode:'INCLUSIVE',tax:5.09,total:99.00});
function App(){const [branch,setBranch]=useState('a'); return <main className="p-4">{location.search.includes('global')?<SystemAdministrationPage initialTab="Tax & Charges"/>:<><button onClick={()=>setBranch('a')}>Outlet A</button><button onClick={()=>setBranch('b')}>Outlet B</button><BranchManagement branchId={branch} permissions={location.search.includes('readOnly')?['branch.view']:['branch.view','settings.manage']}/><div aria-label="Historical financial snapshots"><OrderTotals order={historical}/><ThermalReceipt order={historical}/></div></>}</main>}
createRoot(document.getElementById('root')).render(<App/>);
