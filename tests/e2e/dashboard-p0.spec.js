import { test, expect } from '@playwright/test';
const data = {
  access: { reports:true,orders:true }, sales:{netSales:8.48,settledOrders:1,averageOrderValue:11.48},orders:{total:3,open:1},
  filterOptions:{branches:[{id:'branch-a',name:'Outlet A'},{id:'branch-b',name:'Outlet B'}],staff:[],paymentProviders:[]},
  topProducts:[{product_id:'p1',name:'Most units',quantity:3,revenue:9.90},{product_id:'p2',name:'Highest sales',quantity:1,revenue:20}],
  salesPerformance:[{bucket:'2026-12-01',revenue:11.48,order_count:1,average_order_value:11.48},{bucket:'2026-12-02',revenue:-3,order_count:0,average_order_value:0},{bucket:'2026-12-03',revenue:0,order_count:0,average_order_value:0}],
};
async function setup(page) {
  await page.addInitScript(() => { window.dashboardP0Requests=[]; });
  await page.route('**/src/repositories/admin.repository*', route => route.fulfill({contentType:'application/javascript',body:`
    export function fetchAdminDashboard(filters){return new Promise(resolve=>window.dashboardP0Requests.push({filters,resolve}));}
    export function subscribeAdminDashboard(){return ()=>{};}
  `}));
  await page.clock.setFixedTime(new Date('2026-12-01T16:30:00Z'));
  await page.goto('/tests/e2e/dashboard-p0-harness.html');
  await expect.poll(()=>page.evaluate(()=>window.dashboardP0Requests.length)).toBe(1);
}
async function settle(page,index,result=data){await page.evaluate(({index,result})=>window.dashboardP0Requests[index].resolve({data:result}),{index,result});}

test('P0 KPIs, top-selling sorting and chart metrics render the supplied amounts',async({page})=>{
 await setup(page);await settle(page,0);
 const cards=page.locator('.admin-summary-card');await expect(cards).toHaveCount(3);await expect(cards.nth(0)).toContainText(/RM\s*8\.48/);await expect(cards.nth(1).locator('strong')).toHaveText('3');await expect(cards.nth(2)).toContainText(/RM\s*11\.48/);
 await expect(page.locator('.admin-top-products tbody tr').first()).toContainText('Most units');await page.getByRole('combobox',{name:'Sort top-selling items'}).selectOption('revenue');await expect(page.locator('.admin-top-products tbody tr').first()).toContainText('Highest sales');
 await page.locator('summary').filter({hasText:'More insights'}).click();await page.getByRole('combobox',{name:'Chart metric'}).selectOption('averageOrderValue');await expect(page.getByRole('article').filter({has:page.getByRole('heading',{name:'Sales trend',exact:true})}).locator('span').filter({hasText:/^\s*Average order value\s*$/})).toBeVisible();
 await expect(cards.nth(2)).toContainText('before refunds');
});
test('P0 dates use Malaysia time for today, rolling week, month and custom ranges',async({page})=>{
 await setup(page);await settle(page,0);
 const read=()=>page.evaluate(()=>window.dashboardP0.filters);
 await expect.poll(async()=>[ (await read()).dateFrom,(await read()).dateTo ]).toEqual(['2026-12-02','2026-12-02']);
 await page.getByRole('button',{name:'Last 7 days',exact:true}).click();await expect.poll(async()=>[(await read()).dateFrom,(await read()).dateTo]).toEqual(['2026-11-26','2026-12-02']);
 await page.getByRole('button',{name:'This month',exact:true}).click();await expect.poll(async()=>[(await read()).dateFrom,(await read()).dateTo]).toEqual(['2026-12-01','2026-12-02']);
 await page.getByRole('button',{name:'Custom',exact:true}).click();await page.getByLabel('From date').fill('2026-11-01');await page.getByLabel('To date').fill('2026-11-03');await expect.poll(async()=>[(await read()).dateFrom,(await read()).dateTo]).toEqual(['2026-11-01','2026-11-03']);
 const latest=await page.evaluate(()=>window.dashboardP0Requests.length-1);await settle(page,latest);await settle(page,1,{...data,sales:{netSales:999}});await expect(page.locator('.admin-summary-card').first()).toContainText(/RM\s*8\.48/);
});
test('P0 branch metadata stays available while a new branch loads; previous totals stay hidden',async({page})=>{
 await setup(page);await settle(page,0);await expect(page.locator('.admin-summary-card')).toHaveCount(3);
 await page.evaluate(()=>window.dashboardP0.setFilter('branchId','branch-a'));await expect.poll(()=>page.evaluate(()=>window.dashboardP0Requests.length)).toBe(2);
 await expect(page.locator('.admin-summary-card')).toHaveCount(0);await expect(page.getByLabel('Dashboard query')).toContainText('Outlet B');
 await page.evaluate(()=>window.dashboardP0.setFilter('branchId','branch-b'));await expect.poll(()=>page.evaluate(()=>window.dashboardP0Requests.length)).toBe(3);
 await settle(page,2,{...data,sales:{...data.sales,netSales:20}});await settle(page,1,{...data,sales:{...data.sales,netSales:999}});await expect(page.locator('.admin-summary-card').first()).toContainText(/RM\s*20\.00/);
});
test('P0 a refund-only bucket is drawn below zero and zero values do not look positive',async({page})=>{
 await setup(page);await settle(page,0);await page.locator('summary').filter({hasText:'More insights'}).click();
 const bars=page.locator('div[title^="2026-12-"]');await expect(bars).toHaveCount(3);
 const pos=await bars.nth(0).boundingBox(),neg=await bars.nth(1).boundingBox();expect(neg.y).toBeGreaterThanOrEqual(pos.y+pos.height-1);
 expect(await bars.nth(2).evaluate(node=>node.getBoundingClientRect().height)).toBe(0);
});
test('P0 empty results render zero KPIs and explicit empty product/chart states',async({page})=>{
 await setup(page);await settle(page,0,{...data,sales:{netSales:0,averageOrderValue:0,settledOrders:0},orders:{total:0,open:0},topProducts:[],salesPerformance:[]});
 await expect(page.locator('.admin-summary-card').nth(0)).toContainText(/RM\s*0\.00/);await expect(page.locator('.admin-summary-card').nth(1).locator('strong')).toHaveText('0');await expect(page.locator('.admin-summary-card').nth(2)).toContainText(/RM\s*0\.00/);await expect(page.getByText('No settled item sales for this period.')).toBeVisible();
 await page.locator('summary').filter({hasText:'More insights'}).click();await expect(page.locator('polyline')).toHaveCount(0);
});
