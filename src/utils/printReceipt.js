// Print outside the scrolling app shell so long receipts are not clipped.
export function printReceipt(source, { copies = 1, paperWidth = '80mm' } = {}) {
  if (!source) return false;
  document.getElementById('printable-receipt-batch')?.remove();
  const batch = document.createElement('div');
  batch.id = 'printable-receipt-batch';
  const narrow = String(paperWidth) === '58mm';
  batch.style.setProperty('--receipt-paper-width', narrow ? '58mm' : '80mm');
  batch.style.setProperty('--receipt-side-padding', narrow ? '5mm' : '4mm');
  for (let index = 0; index < Math.min(9, Math.max(1, Math.floor(Number(copies) || 1))); index++) {
    const copy = source.cloneNode(true);
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    copy.classList.add('printable-receipt-copy');
    batch.append(copy);
  }
  document.body.append(batch);
  document.body.classList.add('printing-receipt-batch');
  let timer;
  const cleanup = () => {
    window.clearTimeout(timer);
    window.removeEventListener('afterprint', cleanup);
    batch.remove();
    if (!document.getElementById('printable-receipt-batch')) document.body.classList.remove('printing-receipt-batch');
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  timer = window.setTimeout(cleanup, 60_000);
  try { window.print(); } catch (error) { cleanup(); throw error; }
  return true;
}
