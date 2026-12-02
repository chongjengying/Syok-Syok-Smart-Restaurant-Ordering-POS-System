import React, { useState } from 'react';
import { ArrowRight, BarChart3, BellRing, ClipboardList, Download, ReceiptText, Settings, ShoppingBag, Truck, UtensilsCrossed } from 'lucide-react';
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, translations, translate } from '../utils/i18n';
import { soundFx } from '../utils/audio';
import { APP_VERSION } from '../config/appVersion';

const copy = {
  en: { welcome: 'Welcome back,', continue: 'Continue to POS', delivery: 'Delivery', unavailable: 'Coming soon', restaurant: 'Restaurant POS', online: 'Online', offline: 'Offline', choose: 'Order type', kitchenTerminal: 'This is a kitchen terminal. Sign in on an activated cashier terminal to open a cash shift and take orders or payments.' },
  zh: { welcome: '欢迎回来，', continue: '进入收银系统', delivery: '外送', unavailable: '即将推出', restaurant: '餐厅 POS', online: '在线', offline: '离线', choose: '订单类型', kitchenTerminal: '这是厨房终端。请在已激活的收银终端登录，以开启收银班次、接单或收款。' },
  ms: { welcome: 'Selamat kembali,', continue: 'Teruskan ke POS', delivery: 'Penghantaran', unavailable: 'Akan datang', restaurant: 'POS Restoran', online: 'Dalam talian', offline: 'Luar talian', choose: 'Jenis pesanan', kitchenTerminal: 'Ini terminal dapur. Log masuk pada terminal juruwang yang telah diaktifkan untuk membuka syif tunai, mengambil pesanan atau menerima bayaran.' },
};

export default function WelcomeScreen({
  onStartOrder, onOpenKitchen, onOpenReadyToServe, onOpenReports, onOpenTables,
  onOpenUnpaidOrders, onOpenCashShift, onOpenAdmin, canStartOrder,
  orderSetupIncomplete = false, canAccessAdmin, canAccessKitchen, canAccessReadyToServe,
  canAccessReports, canAccessTables, canAccessUnpaidOrders, canAccessCashShift,
  lang, setLang, enabledLanguages = SUPPORTED_LANGUAGES, installPrompt, handleInstallPwa,
  profile, terminalContext, restaurantName, isOnline,
}) {
  const [mode, setMode] = useState('dine-in');
  const [starting, setStarting] = useState(false);
  const t = translations[lang] || translations.en;
  const words = copy[lang] || copy.en;
  const tr = (key, variables) => translate(lang, key, variables);
  const name = profile?.name || '';
  const staffCode = profile?.username || '';
  const business = terminalContext?.companyName || restaurantName || words.restaurant;
  const kitchenTerminal = terminalContext?.terminalType === 'KITCHEN';
  const canOrderHere = canStartOrder && !kitchenTerminal;
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try { soundFx.playTap(); await onStartOrder(mode); } finally { setStarting(false); }
  };
  const actionClass = 'flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.035] px-4 py-2 text-xs font-bold text-slate-200 transition hover:border-[#ffca28]/60';
  return <div className="h-full w-full overflow-y-auto bg-[#090d10] p-4 text-white sm:p-6">
    <section className="relative mx-auto flex min-h-full max-w-5xl flex-col overflow-hidden rounded-[26px] border border-white/10 bg-[#0d1318] shadow-[0_24px_80px_rgba(0,0,0,.4)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 welcome-food-background" />
      <div className="relative z-10 flex flex-1 flex-col px-5 py-6 sm:px-9 sm:py-8 lg:px-12">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ffca28] text-slate-950"><UtensilsCrossed size={25}/></div><div className="min-w-0"><p className="truncate text-base font-black">{business}</p><p className="text-xs text-slate-400">{words.restaurant}</p></div></div>
          <div className="text-right text-xs font-semibold"><div className="flex items-center justify-end gap-2">{terminalContext?.terminalName || terminalContext?.terminalCode || 'POS'} <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`}/>{isOnline ? words.online : words.offline}</div><p className="mt-1 text-slate-400">{terminalContext?.branchName || terminalContext?.branchCode || ''}</p></div>
        </header>
        <div className="my-auto w-full max-w-2xl py-10 sm:py-14"><p className="text-lg font-semibold text-slate-200">{words.welcome}</p><h1 className="mt-1 break-words text-4xl font-black tracking-tight sm:text-5xl">{name || t.welcomeTitle}</h1><p className="mt-3 text-sm text-slate-400"><span className="capitalize">{profile?.role?.toLowerCase() || ''}</span>{staffCode && <> · ID: {staffCode}</>}</p>
          {orderSetupIncomplete && <p role="status" className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">{tr('orderAccessIncomplete')}</p>}
          {kitchenTerminal && (canStartOrder || canAccessCashShift) && <p role="status" className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">{words.kitchenTerminal}</p>}
          {canOrderHere && <button type="button" onClick={() => void start()} disabled={starting} className="mt-8 flex min-h-16 w-full items-center justify-between rounded-2xl bg-[#ffca28] px-6 text-base font-black text-slate-950 transition hover:bg-[#ffd74d] disabled:opacity-60"><span className="flex-1 text-center">{starting ? '…' : words.continue}</span><ArrowRight size={23}/></button>}
          <div aria-label={words.choose} className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {canOrderHere && [['dine-in',t.dineIn,UtensilsCrossed],['takeaway',t.takeaway,ShoppingBag]].map(([value,label,Icon]) => <button key={value} type="button" aria-pressed={mode===value} onClick={() => setMode(value)} className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-sm font-bold transition ${mode===value ? 'border-[#ffca28] bg-[#ffca28]/5 text-[#ffca28]' : 'border-white/10 bg-[#10171c] text-slate-200 hover:border-white/30'}`}><Icon size={27} strokeWidth={1.7}/>{label}</button>)}
            <div aria-disabled="true" className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#10171c]/70 p-3 text-center text-sm font-bold text-slate-500"><Truck size={27} strokeWidth={1.7}/>{words.delivery}<span className="text-[10px] font-normal">{words.unavailable}</span></div>
            {canAccessReports && <button type="button" onClick={onOpenReports} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#10171c] p-3 text-sm font-bold text-slate-200 hover:border-white/30"><BarChart3 size={27} strokeWidth={1.7}/>{tr('salesReports')}</button>}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {canAccessUnpaidOrders && <button type="button" onClick={onOpenUnpaidOrders} className={actionClass}><ReceiptText size={16}/>{tr('unpaidOrderAction')}</button>}
            {canAccessCashShift && !kitchenTerminal && <button type="button" onClick={onOpenCashShift} className={actionClass}><ReceiptText size={16}/>Cash Shift</button>}
            {canAccessKitchen && <button type="button" onClick={onOpenKitchen} className={actionClass}><ClipboardList size={16}/>{tr('kitchenQueue')}</button>}
            {canAccessReadyToServe && <button type="button" onClick={onOpenReadyToServe} className={actionClass}><BellRing size={16}/>{tr('readyServeCollect')}</button>}
            {canAccessTables && <button type="button" onClick={onOpenTables} className={actionClass}><UtensilsCrossed size={16}/>{tr('tableOperations')}</button>}
            {canAccessAdmin && <button type="button" onClick={onOpenAdmin} className={actionClass}><Settings size={16}/>Administration</button>}
            {installPrompt && <button type="button" onClick={handleInstallPwa} className={actionClass}><Download size={16}/>{t.installPwa}</button>}
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400"><span>{tr('footerVersion')} · {APP_VERSION}</span><div className="flex gap-1" aria-label="Language">{SUPPORTED_LANGUAGES.filter(code => enabledLanguages.includes(code)).map(code => <button key={code} type="button" onClick={() => { soundFx.playTap(); setLang(code); }} aria-pressed={lang===code} className={`min-h-10 rounded-lg px-3 font-semibold ${lang===code ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}>{LANGUAGE_LABELS[code]}</button>)}</div></footer>
      </div>
    </section>
  </div>;
}
