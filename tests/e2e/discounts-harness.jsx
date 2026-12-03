import React from 'react';
import { createRoot } from 'react-dom/client';
import PromotionManagement from '../../src/components/admin/PromotionManagement';
import DiscountActivity from '../../src/components/admin/DiscountActivity';
import { calculateDiscount } from '../../src/services/discount.service';
import '../../src/index.css';
window.calculateDiscount = calculateDiscount;
createRoot(document.getElementById('root')).render(<main className="p-4">{location.search.includes('activity') ? <DiscountActivity/> : <PromotionManagement canManage={!location.search.includes('readOnly')}/>}</main>);
