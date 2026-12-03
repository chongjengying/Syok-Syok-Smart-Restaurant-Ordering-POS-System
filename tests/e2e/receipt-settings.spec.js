import {test,expect} from '@playwright/test';

for (const scenario of ['snapshot','legacy']) {
  test(`payment confirmation uses ${scenario} receipt settings`, async ({page}) => {
    await page.route('**/src/hooks/usePosDisplaySettings*', route => route.fulfill({
      contentType:'application/javascript',body:`export function usePosDisplaySettings(){return {restaurantInfo:{name:'Current company'},receiptConfig:{footerNote:'Current footer'}};}`,
    }));
    await page.route('**/src/hooks/useManualQrPayment*', route => route.fulfill({
      contentType:'application/javascript',body:`export function useManualQrPayment(){return {settings:null};}`,
    }));
    const snapshot = scenario === 'snapshot'
      ? {configuration_snapshot_version:1,restaurant_info:{name:'Original company'},receipt_config:{footerNote:'Original branch footer'},timezone:'Asia/Kuala_Lumpur'}
      : {restaurant_info:{name:'Old schema'}};
    await page.route('**/src/services/payment.service*', route => route.fulfill({
      contentType:'application/javascript',
      body:`export async function getReceipt(){return {data:{receipt:{order_id:'receipt-order',receipt_number:'R1',restaurant_snapshot:${JSON.stringify(snapshot)}}}};}`,
    }));
    await page.goto('/tests/e2e/receipt-settings-harness.html');
    const receipt=page.locator('#printable-receipt');
    if (scenario === 'snapshot') {
      await expect(receipt).toContainText('Original branch footer');
      await expect(receipt).toContainText('Original company');
      await expect(receipt).not.toContainText('Current footer');
    } else {
      await expect(receipt).toContainText('Current footer');
      await expect(receipt).toContainText('Current company');
    }
  });
}
