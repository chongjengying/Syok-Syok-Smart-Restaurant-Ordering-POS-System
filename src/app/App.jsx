import { PosCurrencyContext } from '../hooks/usePosMoney';
import PosMessageDialog from '../components/PosMessageDialog';
import ActiveShiftDialog from '../components/ActiveShiftDialog';
import { isOperatorMode } from '../infrastructure/supabase/client';
import { endOperatorSession, resolveTerminal } from '../services/terminal-context.service';
import { getCurrentCashierShift } from '../services/organization.service';
import { clearDeviceCredential, getDeviceCredential, hasSavedTerminalRegistration } from '../infrastructure/supabase/deviceCredential';
import { shiftError } from '../shared/shiftPresentation';
import React, { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react';
import IpadShell from '../components/IpadShell';
import WelcomeScreen from '../components/WelcomeScreen';
import MenuHomeScreen from '../components/MenuHomeScreen';
import CustomizationModal from '../components/CustomizationModal';
import CartReviewScreen from '../components/CartReviewScreen';
import ReviewOrderScreen from '../components/ReviewOrderScreen';
import TableSelectionScreen from '../components/TableSelectionScreen';
import PaymentScreen from '../components/PaymentScreen';
import PaymentConfirmationScreen from '../components/PaymentConfirmationScreen';
import SplitBillScreen from '../components/SplitBillScreen';
import OrderDetailScreen from '../components/OrderDetailScreen';
import OrderStatusScreen from '../components/OrderStatusScreen';
import AuthScreen from '../components/AuthScreen';
import CompanyOnboarding from '../components/CompanyOnboarding';
import ProfileModal from '../components/ProfileModal';
import { useAuthSession } from '../hooks/useAuthSession';
import { useCart } from '../hooks/useCart';
import { useCheckout } from '../hooks/useCheckout';
import { useTables } from '../hooks/useTables';
import { useProfile } from '../hooks/useProfile';
import { usePermissions } from '../hooks/usePermissions';
import { useUnpaidOrders } from '../hooks/useUnpaidOrders';
import { clearProductCache } from '../services/product-cache.service';
import { getProductById } from '../services/catalog.service';
import { changeCartItemQuantity, removeCartItem as removeCartEntry } from '../services/cart.service';
import { getErrorCode, getPriceChangeMessage, getUserErrorMessage } from '../shared/errorMessages';
import { hasPosCapability, POS_CAPABILITIES } from '../shared/permissions';
import { getStoredLanguage, LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES, translate } from '../utils/i18n';
import { usePosDisplaySettings } from '../hooks/usePosDisplaySettings';
import { canAccessProtectedScreen, getRoleLanding, hasAdminWorkspaceAccess } from '../services/session-authorization.service';
import { useStaffHandoff } from '../hooks/useStaffHandoff';
import StaffSelectorScreen from '../components/StaffSelectorScreen';
import StaffAccessStatusScreen from '../components/StaffAccessStatusScreen';
import TerminalSetupScreen from '../components/TerminalSetupScreen';
import PosStartupScreen from '../components/PosStartupScreen';
import TerminalLockScreen from '../components/TerminalLockScreen';
import CashShiftScreen from '../components/CashShiftScreen';
import { AUTH_ERROR_CODES, signInAnonymously } from '../features/auth/authService';

const KitchenScreen = lazy(() => import('../components/KitchenScreen'));
const ReadyToServeScreen = lazy(() => import('../components/ReadyToServeScreen'));
const ReportsScreen = lazy(() => import('../components/ReportsScreen'));
const TableManagementScreen = lazy(() => import('../components/TableManagementScreen'));
const UnpaidOrdersScreen = lazy(() => import('../components/UnpaidOrdersScreen'));
const AdminShell = lazy(() => import('../components/admin/AdminShell'));

function OperationalScreenLoader({ lang }) {
  return <div className="w-full h-full flex items-center justify-center bg-[#121212] text-[#D4AF37] font-bold">{translate(lang, 'loading')}</div>;
}

function isPosPath(path = '') {
  return path === '/pos' || path.startsWith('/pos/');
}

function adminLandingUrl() {
  const hash = globalThis.location?.hash || '';
  return `/admin${hash.startsWith('#admin/') ? hash : '#admin/dashboard'}`;
}

export default function App() {
  const [staffTransitioning, setStaffTransitioning] = useState(false);
  const [posStartup, setPosStartup] = useState(() => globalThis.location?.pathname === '/pos' && !globalThis.location?.hash?.startsWith('#admin/'));
  const [posEntryPath, setPosEntryPath] = useState(() => {
    const path = globalThis.location?.pathname || '/';
    if (globalThis.location?.hash?.startsWith('#admin/')) return '/admin';
    if (!isPosPath(path)) return path;
    return hasSavedTerminalRegistration() ? '/pos/login' : '/pos/setup';
  });
  // Auth State
  const { session, isLoading: authLoading, error: authError, refreshSession, signOut, isPasswordRecovery, finishPasswordRecovery, notice: sessionNotice, clearNotice, isLocked, lockPending, lockError, lockTerminal, unlockTerminal } = useAuthSession({ suspendValidation: staffTransitioning });
  const {
    profile,
    isLoading: profileLoading,
    error: profileError,
    refetch: refetchProfile,
  } = useProfile(session?.user?.id ? `${session.user.id}:${isOperatorMode()}` : '');
  const permissionState = usePermissions(session?.user?.id ? `${session.user.id}:${isOperatorMode()}` : '');
  const [operatorReady, setOperatorReady] = useState(false);
  const [staffPinSetupComplete, setStaffPinSetupComplete] = useState(false);
  const [terminalContext, setTerminalContext] = useState(null);
  const [terminalCheckError, setTerminalCheckError] = useState(false);
  const [terminalCheckAttempt, setTerminalCheckAttempt] = useState(0);
  const [retryingTerminalSession, setRetryingTerminalSession] = useState(false);
  const [terminalSetupRequested, setTerminalSetupRequested] = useState(false);
  const [activeShift, setActiveShift] = useState(null);
  const [signOutBlocked, setSignOutBlocked] = useState(false);
  const [posRequested, setPosRequested] = useState(false);
  const adminAccount = !isOperatorMode() && (profile?.role === 'ADMIN' || hasAdminWorkspaceAccess(permissionState.permissions));
  const replacingTerminal = terminalSetupRequested && Boolean(session) && !isPasswordRecovery && !adminAccount && !operatorReady && !isOperatorMode();
  const effectivePermissions = useMemo(() => permissionState.permissions || [], [permissionState.permissions]);
  const hasEffectivePermission = (permission) => effectivePermissions.includes(permission);
  const staffHandoff = useStaffHandoff(Boolean(session) && !replacingTerminal && !operatorReady && !adminAccount && terminalContext?.ok === true, session?.user?.id || '');
  useEffect(() => {
    if (!isOperatorMode() && !adminAccount && profile?.role?.startsWith('TERMINAL')) setOperatorReady(false);
  }, [adminAccount, profile]);
  useEffect(() => {
    // An administrator may unbind this device while a replacement code is being entered.
    if (replacingTerminal) return undefined;
    let active = true;
    // Admin accounts use the account session and do not need a physical
    // terminal binding. Wait for profile resolution before deciding whether
    // this session belongs to a POS device.
    if (!session || profileLoading || adminAccount || (session.user?.is_anonymous && !isPosPath(globalThis.location?.pathname || '')) || profile?.role === 'COMPANY_ONBOARDING') {
      if (!session) deviceResetHandled.current = false;
      if (!session || adminAccount) setTerminalContext(null);
      return () => { active = false; };
    }
    const deviceProof = getDeviceCredential();
    void resolveTerminal().then(async (result) => {
      if (!active || deviceProof !== getDeviceCredential()) return;
      if (result.error || !result.data) {
        if (isPosPath(globalThis.location?.pathname || '')) {
          setTerminalContext(null);
          setTerminalCheckError(true);
        }
        return;
      }
      setTerminalCheckError(false);
      setTerminalContext(result.data || null);
      if (isPosPath(globalThis.location?.pathname || '') && ['TERMINAL_AUTH_NOT_BOUND','DEVICE_AUTHENTICATION_INVALID','DEVICE_REVOKED','DEVICE_NOT_ACTIVATED'].includes(result.data?.code) && hasSavedTerminalRegistration() && !deviceResetHandled.current) {
        deviceResetHandled.current = true;
        clearDeviceCredential();
        setOperatorReady(false);
        setPosEntryPath('/pos/setup');
        globalThis.history?.replaceState(null, '', '/pos/setup');
        await signOut();
      }
    }).catch(() => {
      if (active && deviceProof === getDeviceCredential() && isPosPath(globalThis.location?.pathname || '')) {
        setTerminalContext(null);
        setTerminalCheckError(true);
      }
    });
    return () => { active = false; };
  }, [adminAccount, operatorReady, profileLoading, profile?.role, replacingTerminal, session, signOut, terminalCheckAttempt]);

  // Navigation includes order list → detail → payment → confirmation.
  const [currentScreen, setCurrentScreen] = useState(() => globalThis.location?.hash?.startsWith('#admin/') ? 'admin' : 'welcome');
  const [tableSelectionBackScreen, setTableSelectionBackScreen] = useState('welcome');
  const [orderDetailBackScreen, setOrderDetailBackScreen] = useState('unpaidOrders');
  const [paymentReturnScreen, setPaymentReturnScreen] = useState('orderDetail');
  const [paymentConfirmation, setPaymentConfirmation] = useState(null);
  const [splitBillOrderId, setSplitBillOrderId] = useState(null);
  const [stayOnDashboard, setStayOnDashboard] = useState(false);
  const [lang, setLang] = useState(() => getStoredLanguage()); // 'en' | 'zh' | 'ms'
  const hadStoredLanguageAtStartup = useRef(Boolean(globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY)));
  const appliedSystemLanguage = useRef(false);
  const appliedRoleLanding = useRef(false);
  const landingSessionId = useRef('');
  const anonymousAttempted = useRef(false);
  const deviceResetHandled = useRef(false);
  useEffect(() => {
    if (!session) anonymousAttempted.current = false;
  }, [session]);
  const displaySettings = usePosDisplaySettings(Boolean(session) && !profileLoading && profile?.status === 'ACTIVE' && (profile.role === 'ADMIN' || operatorReady), profile?.role !== 'ADMIN');
  const configuredLanguages = Array.isArray(displaySettings?.enabledLanguages)
    ? SUPPORTED_LANGUAGES.filter((code) => displaySettings.enabledLanguages.includes(code))
    : [];
  const enabledLanguages = configuredLanguages.length ? configuredLanguages : SUPPORTED_LANGUAGES;
  const tr = (key, variables) => translate(lang, key, variables);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    if (globalThis.location?.hash?.startsWith('#admin/')) {
      if (globalThis.location?.pathname !== '/admin') globalThis.history?.replaceState(null, '', adminLandingUrl());
      if (posEntryPath !== '/admin') setPosEntryPath('/admin');
      setPosStartup(false);
      return;
    }
    if (!isPosPath(globalThis.location?.pathname || '')) return;
    if (posEntryPath === '/pos/error') { setPosStartup(false); return; }
    const next = replacingTerminal || !hasSavedTerminalRegistration() ? '/pos/setup' : '/pos/login';
    if (next !== posEntryPath) setPosEntryPath(next);
    if (globalThis.location?.pathname !== next) globalThis.history?.replaceState(null, '', next);
    setPosStartup(false);
  }, [posEntryPath, replacingTerminal]);

  useEffect(() => {
    if (!session || profileLoading || permissionState.isLoading || !adminAccount || isOperatorMode()) return;
    if (!isPosPath(globalThis.location?.pathname || '')) return;
    globalThis.history?.replaceState(null, '', adminLandingUrl());
    setCurrentScreen('admin');
  }, [adminAccount, permissionState.isLoading, profileLoading, session]);

  useEffect(() => {
    if (authLoading || session || posStartup || isPasswordRecovery || anonymousAttempted.current) return;
    if (!isPosPath(globalThis.location?.pathname || '')) return;
    if (posEntryPath !== '/pos/setup' || hasSavedTerminalRegistration()) return;
    anonymousAttempted.current = true;
    void signInAnonymously().then(async result => {
      if (result.error) {
        setPosEntryPath('/pos/error');
        globalThis.history?.replaceState(null, '', '/pos/error');
        return;
      }
      await refreshSession();
    });
  }, [authLoading, isPasswordRecovery, posEntryPath, posStartup, refreshSession, session]);

  // Cart & Order State
  const {
    cart,
    clearCart,
    replaceCart,
  } = useCart();

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [diningMode, setDiningMode] = useState('takeaway'); // 'dine-in' | 'takeaway'
  const [selectedTable, setSelectedTable] = useState(null);
  const { tables, isLoading: tablesLoading, error: tablesError, refresh: refreshTables } = useTables(Boolean(session) && operatorReady && isOperatorMode() && !isLocked && !staffTransitioning);
  const [grandTotal, setGrandTotal] = useState(0);
  const [orderContextError, setOrderContextError] = useState('');
  const [isOpeningOrder, setIsOpeningOrder] = useState(false);
  const openingOrderInFlight = useRef(false);
  const [orderSubmitError, setOrderSubmitError] = useState('');
  const [orderNotice, setOrderNotice] = useState('');
  const [isSendingOrder, setIsSendingOrder] = useState(false);
  const openingCustomization = useRef(false);
  const takeawayConfirmationInFlight = useRef(false);
  const [takeawayPackaging, setTakeawayPackaging] = useState(['PAPER_BAG', 'NAPKIN']);
  const orderPermissions = ['order.create', 'order.view', 'order.edit', 'order.submit'];
  const canStartOrder = orderPermissions.every(hasEffectivePermission) && hasPosCapability(profile?.role, POS_CAPABILITIES.START_ORDER);
  const orderSetupIncomplete = hasPosCapability(profile?.role, POS_CAPABILITIES.START_ORDER) && orderPermissions.some(hasEffectivePermission) && !canStartOrder;
  const canAccessCashShift = hasEffectivePermission('cash.shift.view');
  const canMoveCash = hasEffectivePermission('cash.movement');
  const canAccessUnpaidOrders = hasEffectivePermission('order.view') && hasPosCapability(profile?.role, POS_CAPABILITIES.VIEW_UNPAID_ORDERS);
  const canAccessPayments = hasEffectivePermission('payment.view') && hasEffectivePermission('payment.create') && hasPosCapability(profile?.role, POS_CAPABILITIES.TAKE_PAYMENT);
  const canApplyVoucher = hasEffectivePermission('voucher.apply');
  const {
    orders: unpaidOrders,
    isLoading: unpaidOrdersLoading,
    error: unpaidOrdersError,
  } = useUnpaidOrders(Boolean(session) && currentScreen === 'tableSelection' && canAccessUnpaidOrders && !isLocked, 100);
  const activeTakeawayOrders = unpaidOrders.filter((order) => order.diningMode === 'takeaway');
  const selectedTableLabel = tables.find((table) => table.id === selectedTable)?.tableNumber || '';
  const {
    activeOrder,
    draftCart,
    orderHistory,
    pendingOrder,
    authoritativeTotal,
    isRestoring: checkoutRestoring,
    beginCheckout,
    cancelPendingCheckout,
    createDraftContext,
    discardDraft,
    openExistingOrder,
    prepareTakeawayPayment,
    applyVoucher,
    removeVoucher,
    sendOrder,
    saveDraftCart,
    startNewOrderContext,
    submitPayment,
    resetCheckout,
  } = useCheckout({
    enabled: Boolean(session) && operatorReady && isOperatorMode(),
    cart,
    diningMode,
    tableId: selectedTable,
    tableLabel: selectedTableLabel,
    canApplyVoucher,
  });

  // Customization Modal State
  const [activeCustomization, setActiveCustomization] = useState({
    isOpen: false,
    dish: null,
    existingCartItem: null,
    cartItemIndex: -1
  });

  const handleLogout = async () => {
    if (isOperatorMode()) {
      const ended = await endOperatorSession();
      if (ended.error) {
        if (getErrorCode(ended.error) === 'ACTIVE_SHIFT_SIGN_OUT_BLOCKED') {
          setOrderContextError('');
          setSignOutBlocked(true);
          return { ...ended, handled: true };
        }
        setOrderContextError(getUserErrorMessage(ended.error));
        return ended;
      }
      setIsProfileOpen(false);
      unlockTerminal();
      setOperatorReady(false);
      setCurrentScreen('welcome');
      clearCart();
      clearProductCache();
      resetCheckout();
      appliedRoleLanding.current = false;
      globalThis.history?.replaceState(null, '', '/pos/login');
      return { error: null };
    }
    const loginPath = adminAccount || !isPosPath(globalThis.location?.pathname || '') ? '/admin/login' : '/pos/login';
    await discardDraft();
    const { error } = await signOut();
    if (error) return { error };
    setIsProfileOpen(false);
    setCurrentScreen('welcome');
    clearCart();
    clearProductCache();
    resetCheckout();
    globalThis.history?.replaceState(null, '', loginPath);
    setPosEntryPath(loginPath);
    return { error: null };
  };

  useEffect(() => {
    let active = true;
    if (isLocked || staffTransitioning || !operatorReady || !isOperatorMode() || !(permissionState.permissions || []).includes('cash.shift.view')) { setActiveShift(null); return undefined; }
    const load = async () => {
      const result = await getCurrentCashierShift();
      if (active && !result.error) setActiveShift(result.data || null);
    };
    void load();
    const timer = window.setInterval(load, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [operatorReady, currentScreen, isLocked, staffTransitioning, permissionState.permissions]);

  const handleAuthenticatedLogin = async () => {
    const result = await refreshSession();
    const signedInAsAdmin = result?.data?.staff?.role === 'ADMIN';
    if (!result?.error && signedInAsAdmin) {
      setOperatorReady(true);
      setCurrentScreen('admin');
      globalThis.history?.replaceState(null, '', adminLandingUrl());
    }
    return result;
  };

  const retryTerminalCheck = () => {
    if (session) {
      setTerminalCheckError(false);
      setTerminalCheckAttempt(value => value + 1);
      return;
    }
    setRetryingTerminalSession(true);
    void refreshSession().catch(() => setTerminalCheckError(true)).finally(() => setRetryingTerminalSession(false));
  };

  const startNewTerminalSetup = () => {
    clearDeviceCredential();
    anonymousAttempted.current = false;
    setTerminalSetupRequested(false);
    setTerminalCheckError(false);
    setPosEntryPath('/pos/setup');
    globalThis.history?.replaceState(null, '', '/pos/setup');
  };

  const cancelTerminalSetup = () => {
    setTerminalContext(null);
    setTerminalSetupRequested(false);
  };

  const continueToStaffSignIn = async () => {
    const result = await resolveTerminal();
    if (result.error || result.data?.ok !== true) return result;
    const refreshed = await refetchProfile({ background: true });
    if (refreshed?.error || refreshed?.data?.role !== 'TERMINAL') {
      return { ...result, error: refreshed?.error || new Error('Terminal profile could not be loaded.') };
    }
    setTerminalContext(result.data);
    setTerminalSetupRequested(false);
    setPosEntryPath('/pos/login');
    globalThis.history?.replaceState(null, '', '/pos/login');
    return result;
  };

  const handleSwitchStaff = async () => {
    if (staffTransitioning) return;
    setStaffTransitioning(true);
    try {
      const discarded = await discardDraft();
      if (discarded.error) { setOrderContextError(discarded.error.message); return; }
      const ended = await endOperatorSession({ handoff: true });
      if (ended.error) { setOrderContextError(ended.error.message); return; }
      staffHandoff.cancel();
      unlockTerminal();
      setPosRequested(true);
      setIsProfileOpen(false);
      globalThis.history?.replaceState(null, '', '/pos/login');
      setCurrentScreen('welcome');
      clearCart();
      clearProductCache();
      resetCheckout();
      appliedRoleLanding.current = false;
      setOperatorReady(false);
    } finally {
      setStaffTransitioning(false);
    }
  };

  // Listen for PWA Install Prompt & Network Online/Offline
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  useEffect(() => {
    globalThis.localStorage?.setItem(LANGUAGE_STORAGE_KEY, lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    document.documentElement.dataset.language = lang;
  }, [lang]);

  useEffect(() => {
    if (!displaySettings) return;
    const enabledLanguages = Array.isArray(displaySettings.enabledLanguages) ? displaySettings.enabledLanguages : ['en', 'zh', 'ms'];
    const defaultLanguage = enabledLanguages.includes(displaySettings.defaultLanguage) ? displaySettings.defaultLanguage : enabledLanguages[0];
    if (!defaultLanguage) return;
    if ((!appliedSystemLanguage.current && !hadStoredLanguageAtStartup.current) || !enabledLanguages.includes(lang)) setLang(defaultLanguage);
    appliedSystemLanguage.current = true;
  }, [displaySettings, lang]);

  const handleInstallPwa = () => {
    if (installPrompt) {
      installPrompt.prompt();
      installPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          setInstallPrompt(null);
        }
      });
    }
  };

  // Customization Handlers
  const handleOpenCustomization = async (dish, existingCartItem = null, index = -1) => {
    if (openingCustomization.current) return;
    openingCustomization.current = true;
    try {
      const current = await getProductById(dish.id);
      if (current.error || !current.data) {
        setOrderContextError(getUserErrorMessage(current.error, 'This product is no longer available. Refresh the menu and choose another item.'));
        return;
      }
      setOrderContextError('');
      setActiveCustomization({ isOpen: true, dish: current.data, existingCartItem, cartItemIndex: index });
    } catch (error) {
      setOrderContextError(getUserErrorMessage(error, 'Unable to refresh this product. Check the network and try again.'));
    } finally {
      openingCustomization.current = false;
    }
  };

  const handleCloseCustomization = () => {
    setActiveCustomization({
      isOpen: false,
      dish: null,
      existingCartItem: null,
      cartItemIndex: -1
    });
  };

  const persistCart = async (nextCart) => {
    setOrderSubmitError('');
    replaceCart(nextCart);
    const result = await saveDraftCart(nextCart);
    if (result.error) {
      const message = getUserErrorMessage(result.error, 'Unable to save the order draft.');
      setOrderSubmitError(message);
      replaceCart(result.restoredCart ?? draftCart);
      return Object.assign(new Error(message), { code: result.error.code });
    }
    return null;
  };

  const handleSaveCustomization = async (newItem, index) => {
    const nextCart = index < 0
      ? [...cart, newItem]
      : cart.map((entry, entryIndex) => (entryIndex === index ? newItem : entry));
    const error = await persistCart(nextCart);
    if (error) throw error;
    handleCloseCustomization();
  };

  const handleChangeCartQuantity = async (index, delta) => {
    await persistCart(changeCartItemQuantity(cart, index, delta));
  };

  const handleRemoveCartItem = async (index) => {
    await persistCart(removeCartEntry(cart, index));
  };

  const handleClearCart = async () => { await persistCart([]); };

  // Flow Navigation Handlers
  const handleStartOrder = async (mode = 'dine-in') => {
    if (canAccessCashShift) {
      const currentShift = await getCurrentCashierShift();
      if (currentShift.error) {
        setOrderContextError(shiftError(currentShift.error));
        return;
      }
      if (!currentShift.data?.id) {
        setOrderContextError('Open a shift before starting an order.');
        setCurrentScreen('cashShift');
        return;
      }
    }
    // Order creation still atomically requires an open shift on the backend.
    // Waiters do not need access to the drawer's financial summary to order.
    setStayOnDashboard(false);
    const discarded = await discardDraft();
    if (discarded.error) {
      setOrderContextError(getUserErrorMessage(discarded.error, 'Unable to close the previous draft.'));
      return;
    }
    clearCart();
    startNewOrderContext();
    setDiningMode(mode === 'takeaway' ? 'takeaway' : 'dine-in');
    setSelectedTable(null);
    setGrandTotal(0);
    setOrderContextError('');
    setOrderNotice('');
    setTableSelectionBackScreen('welcome');
    setCurrentScreen('tableSelection');
  };

  const handleCheckoutFromMenu = () => {
    setCurrentScreen('cartReview');
  };

  const handleReturnToDashboard = () => {
    setStayOnDashboard(true);
    setOrderSubmitError('');
    setCurrentScreen('welcome');
  };

  const handleReviewOrder = () => {
    setOrderSubmitError('');
    setCurrentScreen('orderReview');
  };

  const handleReviewConfirmation = async (computedTotal) => {
    if (diningMode !== 'takeaway') return handleSendOrder(computedTotal);
    if (takeawayConfirmationInFlight.current) return { data: null, error: null };
    if (!canAccessPayments) {
      setOrderSubmitError(tr('paymentRoleRequired'));
      return { data: null, error: new Error(tr('paymentRoleRequired')) };
    }
    takeawayConfirmationInFlight.current = true;
    setGrandTotal(computedTotal);
    setOrderSubmitError('');
    setIsSendingOrder(true);
    let result;
    try {
      result = await prepareTakeawayPayment(takeawayPackaging);
    } catch (error) {
      result = { data: null, error };
    } finally {
      takeawayConfirmationInFlight.current = false;
      setIsSendingOrder(false);
    }
    if (result.error) {
      if (result.restoredCart) replaceCart(result.restoredCart);
      setOrderSubmitError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
      return result;
    }
    beginCheckout();
    setPaymentConfirmation(null);
    setPaymentReturnScreen('orderReview');
    setCurrentScreen('payment');
    return result;
  };

  const handleChangeTable = async () => {
    if (activeOrder?.status === 'DRAFT' || activeOrder?.isLocalDraft) {
      const result = await discardDraft();
      if (result.error) {
        setOrderSubmitError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
        return;
      }
      startNewOrderContext();
      clearCart();
    }
    setOrderContextError('');
    setTableSelectionBackScreen('menu');
    setCurrentScreen('tableSelection');
  };

  const handleSendOrder = async (computedTotal) => {
    const expectedTotal = Number(computedTotal || 0);
    setGrandTotal(computedTotal);
    setOrderSubmitError('');
    setIsSendingOrder(true);
    let result;
    try {
      result = await sendOrder();
    } catch (error) {
      result = { data: null, error };
    } finally { setIsSendingOrder(false); }
    if (result.error) {
      if (result.restoredCart) replaceCart(result.restoredCart);
      setOrderSubmitError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
      return result;
    }
    const persistedTotal = Number(result.data?.total || 0);
    setOrderNotice(getPriceChangeMessage(expectedTotal, persistedTotal));
    clearCart();
    setCurrentScreen('orderStatus');
    return result;
  };

  const handleOpenOrderContext = async () => {
    if (openingOrderInFlight.current) return;
    openingOrderInFlight.current = true;
    setIsOpeningOrder(true);
    try {
    setOrderContextError('');
    if (activeOrder && !['DRAFT', 'LOCAL_DRAFT'].includes(activeOrder.status) && activeOrder.tableId !== selectedTable) {
      setOrderContextError(tr('currentSubmittedOrderLocked'));
      return;
    }
    if (diningMode === 'takeaway') {
      setSelectedTable(null);
      startNewOrderContext();
      clearCart();
      const result = await createDraftContext('takeaway', null);
      if (result.error) {
        setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
        return;
      }
      setCurrentScreen('menu');
      return;
    }
    const table = tables.find(({ id }) => id === selectedTable);
    if (!table) {
      setOrderContextError(tr('selectTableBeforeContinuing'));
      return;
    }
    let reopenedExistingOrder = false;
    if (table.status === 'OCCUPIED' && table.activeOrder) {
      if (table.activeOrder.paymentStatus === 'PAID') {
        startNewOrderContext();
        const result = await createDraftContext('dine-in', table.id, table.tableNumber);
        if (result.error) {
          setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
          return;
        }
      } else {
        const result = await openExistingOrder(table.activeOrder.id, table.tableNumber);
        if (result.error) {
          setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
          return;
        }
        reopenedExistingOrder = true;
      }
    } else if (table.status === 'OCCUPIED') {
      startNewOrderContext();
      const result = await createDraftContext('dine-in', table.id, table.tableNumber);
      if (result.error) {
        setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
        return;
      }
    } else if (table.status === 'AVAILABLE') {
      startNewOrderContext();
      const result = await createDraftContext('dine-in', table.id, table.tableNumber);
      if (result.error) {
        setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
        return;
      }
    } else {
      setOrderContextError(tr('tableUnavailableForOrdering'));
      return;
    }
    clearCart();
    if (reopenedExistingOrder) setOrderDetailBackScreen('tableSelection');
    setCurrentScreen(reopenedExistingOrder ? 'orderDetail' : 'menu');
    } catch (error) {
      setOrderContextError(getUserErrorMessage(error, tr('unexpectedRetry')));
    } finally {
      openingOrderInFlight.current = false;
      setIsOpeningOrder(false);
    }
  };

  const handleProceedToPayment = () => {
    if (!canAccessPayments) {
      setOrderSubmitError(tr('paymentRoleRequired'));
      return;
    }
    beginCheckout();
    setPaymentConfirmation(null);
    setPaymentReturnScreen(currentScreen === 'orderDetail' ? 'orderDetail' : 'orderStatus');
    setCurrentScreen('payment');
  };

  const handleOpenSplitBill = () => {
    setSplitBillOrderId(activeOrder?.id || pendingOrder?.id || null);
    setCurrentScreen('splitBill');
  };

  const handleBackFromPayment = async () => {
    const { error } = await cancelPendingCheckout();
    if (error) return { error };
    setCurrentScreen(paymentReturnScreen);
    return { error: null };
  };

  const handlePayment = async (paymentDetails) => {
    const result = await submitPayment(paymentDetails);
    if (result.error) return result;
    setPaymentConfirmation({
      order: result.data,
      paymentMethod: paymentDetails.paymentMethod,
      receivedAmount: paymentDetails.receivedAmount,
      changeAmount: paymentDetails.changeAmount,
      paymentReference: paymentDetails.paymentReference,
    });
    setCurrentScreen('paymentConfirmation');
    return { error: null };
  };

  const handlePaymentConfirmationDone = () => {
    clearCart();
    resetCheckout();
    setPaymentConfirmation(null);
    setSelectedTable(null);
    setStayOnDashboard(false);
    setCurrentScreen('welcome');
  };

  const handleSplitBillDone = () => {
    clearCart();
    resetCheckout();
    setSplitBillOrderId(null);
    setSelectedTable(null);
    setStayOnDashboard(false);
    setCurrentScreen('unpaidOrders');
  };

  const handleResetOrder = async () => {
    const result = await discardDraft();
    if (result.error) {
      setOrderSubmitError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
      return;
    }
    clearCart();
    resetCheckout();
    setSelectedTable(null);
    setCurrentScreen('welcome');
  };

  const handleAddItems = () => {
    clearCart();
    setOrderSubmitError('');
    setCurrentScreen('menu');
  };

  const handleOpenUnpaidOrder = async (order, backScreen = 'unpaidOrders') => {
    setOrderContextError('');
    const result = await openExistingOrder(order.id, order.table?.tableNumber || '');
    if (result.error) {
      setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
      return result;
    }
    setDiningMode(order.diningMode);
    setSelectedTable(order.table?.id || null);
    clearCart();
    setOrderDetailBackScreen(backScreen);
    setCurrentScreen('orderDetail');
    return result;
  };

  const handleCheckTableOrderStatus = async (table, progressOrder = table?.activeOrder) => {
    setOrderContextError('');
    if (!table?.id || !progressOrder?.id || !['UNPAID', 'PARTIALLY_PAID', 'PAID'].includes(progressOrder.paymentStatus)) {
      setOrderContextError(tr('noActiveProgressOrder'));
      return;
    }
    const result = await openExistingOrder(progressOrder.id, table.tableNumber);
    if (result.error) {
      setOrderContextError(getUserErrorMessage(result.error, tr('unexpectedRetry')));
      return;
    }
    setDiningMode('dine-in');
    setSelectedTable(table.id);
    clearCart();
    setCurrentScreen('orderStatus');
  };

  useEffect(() => {
    if (!selectedTable || tablesLoading) return;
    const table = tables.find(({ id }) => id === selectedTable);
    if (!table || !['AVAILABLE', 'OCCUPIED'].includes(table.status)) setSelectedTable(null);
  }, [selectedTable, tables, tablesLoading]);

  useEffect(() => {
    replaceCart(draftCart);
  }, [draftCart, replaceCart]);

  useEffect(() => {
    if (checkoutRestoring || stayOnDashboard || !activeOrder || currentScreen !== 'welcome') return;
    setDiningMode(activeOrder.diningMode);
    setSelectedTable(activeOrder.tableId || null);
    setCurrentScreen(activeOrder.status === 'DRAFT' || draftCart.length > 0 ? 'menu' : 'orderStatus');
  }, [activeOrder, checkoutRestoring, currentScreen, draftCart.length, stayOnDashboard]);

  const canAccessKitchen = (hasEffectivePermission('order.view') || hasEffectivePermission('order.kitchen.manage')) && hasPosCapability(profile?.role, POS_CAPABILITIES.OPERATE_KITCHEN);
  const canAccessReadyToServe = hasEffectivePermission('order.view') && hasPosCapability(profile?.role, POS_CAPABILITIES.SERVE_ORDER);
  const canAccessReports = hasEffectivePermission('report.view') && hasPosCapability(profile?.role, POS_CAPABILITIES.VIEW_REPORTS);
  const canAccessTables = hasEffectivePermission('table.view') && hasPosCapability(profile?.role, POS_CAPABILITIES.OPERATE_TABLES);
  const canManageProducts = ['product.create', 'product.edit', 'product.manage_image']
    .some((permission) => hasEffectivePermission(permission));
  const canAccessAdmin = !isOperatorMode() && (profile?.role === 'ADMIN' || hasAdminWorkspaceAccess(effectivePermissions));
  useEffect(() => {
    // Administrators authenticate with email/password and do not require the
    // operational staff PIN handoff used by cashiers, waiters, and kitchen staff.
    if (profile?.status === 'ACTIVE' && adminAccount && !operatorReady && !posRequested) setOperatorReady(true);
  }, [adminAccount, operatorReady, posRequested, profile]);
  useEffect(() => {
    if (!authLoading && session && profile && !profileLoading && !permissionState.isLoading && currentScreen === 'admin' && !canAccessAdmin) {
      globalThis.history?.replaceState(null, '', globalThis.location?.pathname || '/');
      setCurrentScreen('welcome');
    }
  }, [authLoading, canAccessAdmin, currentScreen, permissionState.isLoading, profile, profileLoading, session]);

  useEffect(() => {
    if (!session) {
      setPosRequested(false);
      setStaffPinSetupComplete(false);
      appliedRoleLanding.current = false;
      landingSessionId.current = '';
      setOperatorReady(false);
      return;
    }
    if (landingSessionId.current !== session.user.id) {
      appliedRoleLanding.current = false;
      landingSessionId.current = session.user.id;
    }
    if (!operatorReady) return;
    if (!profile || profile.status !== 'ACTIVE' || profileLoading || permissionState.isLoading || (profile.role === 'KITCHEN' && permissionState.error) || appliedRoleLanding.current) return;
    appliedRoleLanding.current = true;
    const landing = isOperatorMode() ? (profile.role === 'KITCHEN' ? 'kitchen' : 'welcome') : adminAccount ? 'admin' : getRoleLanding(profile.role);
    if (landing === 'admin') {
      globalThis.history?.replaceState(null, '', adminLandingUrl());
      setCurrentScreen('admin');
    } else if (landing === 'kitchen') {
      globalThis.history?.replaceState(null, '', isPosPath(globalThis.location?.pathname || '') ? '/pos/kitchen' : globalThis.location?.pathname || '/');
      setCurrentScreen('kitchen');
    } else {
      globalThis.history?.replaceState(null, '', globalThis.location?.pathname?.startsWith('/pos') ? '/pos/sales' : globalThis.location?.pathname || '/');
      setCurrentScreen('welcome');
    }
  }, [adminAccount, operatorReady, permissionState.error, permissionState.isLoading, profile, profileLoading, session]);

  useEffect(() => {
    if (!session || !profile || profileLoading || permissionState.isLoading || (profile.role === 'KITCHEN' && permissionState.error)) return;
    if (currentScreen === 'admin' && canAccessAdmin) return;
    if (!canAccessProtectedScreen(currentScreen, profile?.role, effectivePermissions)) {
      globalThis.history?.replaceState(null, '', globalThis.location?.pathname || '/');
      setCurrentScreen(profile?.role === 'KITCHEN' && canAccessKitchen ? 'kitchen' : 'welcome');
    }
  }, [canAccessAdmin, canAccessKitchen, canAccessPayments, canAccessReadyToServe, canAccessReports, canAccessTables, canAccessUnpaidOrders, canStartOrder, currentScreen, effectivePermissions, permissionState.error, permissionState.isLoading, profile, profileLoading, session]);
  // Show a full-screen loading state while checking session
  if (staffTransitioning) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><StaffAccessStatusScreen isOnline={isOnline} mode="checking" /></IpadShell>;
  }
  if (isLocked) {
    return <><TerminalLockScreen staff={profile} onUnlock={unlockTerminal} onLogout={handleLogout} onSwitchStaff={handleSwitchStaff} lockPending={lockPending} lockError={lockError} onRetryLock={lockTerminal} />{signOutBlocked && <ActiveShiftDialog locked lang={lang} onDismiss={() => setSignOutBlocked(false)} />}</>;
  }
  if (posStartup) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><PosStartupScreen /></IpadShell>;
  }
  if (authLoading || (session && (profileLoading || checkoutRestoring))) {
    return (
      <IpadShell
        isOnline={isOnline}
        lang={lang}
        setLang={setLang}
        enabledLanguages={enabledLanguages}
      >
        <StaffAccessStatusScreen isOnline={isOnline} mode={checkoutRestoring ? 'restoring' : 'checking'} />
      </IpadShell>
    );
  }

  // An anonymous terminal setup session can remain in this browser. Opening an
  // admin URL must still offer email/password sign-in for an administrator.
  if (session?.user?.is_anonymous && !isPosPath(globalThis.location?.pathname || '')) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}>
      <AuthScreen lang={lang} setLang={setLang} enabledLanguages={enabledLanguages} onSignedIn={handleAuthenticatedLogin} sessionNotice={sessionNotice} onDismissSessionNotice={clearNotice} mode="admin" />
    </IpadShell>;
  }

  const posRouteRequested = isPosPath(globalThis.location?.pathname || '') || posEntryPath.startsWith('/pos');
  const restoringSavedSession = !session && hasSavedTerminalRegistration();
  if (!isPasswordRecovery && posRouteRequested && !adminAccount && (terminalCheckError || restoringSavedSession)) {
    const sessionMissing = restoringSavedSession && (!authError || authError.code === AUTH_ERROR_CODES.SESSION_EXPIRED);
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}>
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#0A0A0F] p-8 text-center text-white">
        <h1 className="text-2xl font-black">{sessionMissing ? 'Device sign-in required' : 'Unable to check this terminal'}</h1>
        <p className="max-w-md text-sm text-gray-300">{sessionMissing
          ? 'The saved device sign-in is unavailable. Retry the connection, or ask an administrator to replace this device and issue a new activation code.'
          : 'Check your connection and try again. Any saved device registration is kept.'}</p>
        <button type="button" disabled={retryingTerminalSession} onClick={retryTerminalCheck} className="rounded-xl bg-[#D4AF37] px-6 py-3 font-black text-black disabled:opacity-60">
          {retryingTerminalSession ? 'Checking connection…' : 'Retry connection'}
        </button>
        {sessionMissing && <button type="button" disabled={retryingTerminalSession} onClick={startNewTerminalSetup} className="rounded-xl border border-white/20 px-6 py-3 text-sm font-bold disabled:opacity-60">Use a new activation code</button>}
      </div>
    </IpadShell>;
  }

  // Not authenticated → show Login Screen (inside IpadShell for consistent framing)
  if (!session || isPasswordRecovery) {
    // Anonymous device authentication must finish before the activation form
    // mounts; otherwise session restoration discards a code already being typed.
    if (!isPasswordRecovery && posRouteRequested && posEntryPath !== '/pos/error') {
      return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><PosStartupScreen title="Connecting to POS terminal" /></IpadShell>;
    }
    if (!isPasswordRecovery && posEntryPath === '/pos/error') {
      return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#0A0A0F] p-8 text-center text-white"><h1 className="text-2xl font-black text-red-300">Terminal unavailable</h1><p className="max-w-md text-sm text-gray-400">A secure device session could not be started. Check the connection and try again.</p><button onClick={() => { anonymousAttempted.current = false; setPosEntryPath('/pos/setup'); globalThis.history?.replaceState(null, '', '/pos/setup'); }} className="rounded-xl bg-[#D4AF37] px-6 py-3 font-black text-black">Retry connection</button></div></IpadShell>;
    }
    return (
      <IpadShell
        isOnline={isOnline}
        lang={lang}
        setLang={setLang}
        enabledLanguages={enabledLanguages}
      >
        <AuthScreen
          lang={lang}
          setLang={setLang}
          enabledLanguages={enabledLanguages}
          passwordRecovery={isPasswordRecovery}
          onPasswordRecovered={finishPasswordRecovery}
          onSignedIn={handleAuthenticatedLogin}
          sessionNotice={sessionNotice}
          onDismissSessionNotice={clearNotice}
          mode={isPosPath(globalThis.location?.pathname || '') || posEntryPath.startsWith('/pos') ? 'terminal' : 'admin'}
        />
      </IpadShell>
    );
  }

  if (profile?.role === 'COMPANY_ONBOARDING') {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><CompanyOnboarding stage={profile.onboardingStage} onSignOut={handleLogout} /></IpadShell>;
  }

  if (posRouteRequested && replacingTerminal) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}>
      <TerminalSetupScreen currentTerminal={terminalContext} onActivated={continueToStaffSignIn} onCancel={cancelTerminalSetup} />
    </IpadShell>;
  }

  if (posRouteRequested && !adminAccount && !operatorReady && !terminalContext) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><PosStartupScreen /></IpadShell>;
  }

  if (profileError || !profile || profile.status !== 'ACTIVE' || (!adminAccount && profile.role === 'TERMINAL_SETUP')) {
    if (['TERMINAL_AUTH_NOT_BOUND','DEVICE_AUTHENTICATION_INVALID','DEVICE_REVOKED','DEVICE_NOT_ACTIVATED'].includes(terminalContext?.code)) {
      return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><TerminalSetupScreen onActivated={continueToStaffSignIn} onResume={continueToStaffSignIn} /></IpadShell>;
    }
    if (posEntryPath.startsWith('/pos') && terminalContext?.code) {
      return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}><div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#0A0A0F] p-8 text-center text-white"><h1 className="text-2xl font-black text-red-300">Terminal unavailable</h1><p className="max-w-md text-sm text-gray-400">This terminal credential is invalid or inactive. Contact an administrator.</p><button onClick={handleLogout} className="rounded-xl bg-[#D4AF37] px-6 py-3 font-black text-black">Return to setup</button></div></IpadShell>;
    }
    return (
      <IpadShell
        isOnline={isOnline}
        lang={lang}
        setLang={setLang}
        enabledLanguages={enabledLanguages}
      >
        <div className="w-full h-full bg-[#121212] text-white flex flex-col items-center justify-center gap-4 p-8 text-center">
          <h1 className="text-2xl font-black text-[#D4AF37]">{tr('terminalUnavailable')}</h1>
          <p className="max-w-md text-sm text-gray-400">
            {profile?.status === 'INACTIVE'
              ? tr('staffPendingActivation')
              : profile?.status && profile.status !== 'ACTIVE'
                ? tr('staffAccessDisabled', { status: profile.status.toLowerCase() })
              : profileError || 'A valid staff profile could not be loaded.'}
          </p>
          <button onClick={handleLogout} className="rounded-xl bg-[#D4AF37] px-6 py-3 text-sm font-black text-[#121212]">
            {tr('signOut')}
          </button>
        </div>
      </IpadShell>
    );
  }

  if (!operatorReady && !adminAccount) {
    return (
      <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}>
        <StaffSelectorScreen
          staff={staffHandoff.staff}
          selectedStaff={staffHandoff.selected}
          isLoading={staffHandoff.isLoading}
          isSubmitting={staffHandoff.isSubmitting}
          error={staffHandoff.error}
          errorCode={staffHandoff.errorCode}
          isOnline={isOnline}
          onSelect={(staff) => { setStaffPinSetupComplete(false); staffHandoff.select(staff); }}
          onCancel={staffHandoff.cancel}
          onRetry={staffHandoff.refresh}
          onSetUpTerminal={posRouteRequested && !isOperatorMode() && terminalContext?.ok === true ? () => setTerminalSetupRequested(true) : undefined}
          onSubmit={async (pin) => {
            const result = await staffHandoff.submitPin(pin);
            if (result.ok) {
              await refreshSession();
              setOperatorReady(!result.pinResetRequired);
            }
            return result.ok;
          }}
          onSetupPin={async (pin) => {
            const ok = await staffHandoff.setupPin(pin);
            if (ok) {
              setStaffPinSetupComplete(true);
              await endOperatorSession({ alreadyEnded: true });
            }
            return ok;
          }}
          setupComplete={staffPinSetupComplete}
          onSetupComplete={async () => {
            const ended = await endOperatorSession({ handoff: true });
            if (ended.error) return ended;
            staffHandoff.cancel();
            setStaffPinSetupComplete(false);
            setOperatorReady(false);
            setCurrentScreen('welcome');
            globalThis.history?.replaceState(null, '', '/pos/login');
            return ended;
          }}
          currentUserId={session.user.id}
          pinResetRequired={staffHandoff.pinResetRequired}
          terminalContext={terminalContext}
          canConfigurePins={profile.role === 'ADMIN'}
          onConfigurePins={() => {
            appliedRoleLanding.current = true;
            globalThis.history?.replaceState(null, '', '/admin#admin/users');
            setCurrentScreen('admin');
            setOperatorReady(true);
          }}
          canSkip={false}
          onSkip={() => {}}
        />
      </IpadShell>
    );
  }

  if (profile.role === 'KITCHEN' && permissionState.error) {
    return <IpadShell isOnline={isOnline} lang={lang} setLang={setLang} enabledLanguages={enabledLanguages}>
      <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#121212] p-8 text-center text-white">
        <h1 className="text-2xl font-black text-[#D4AF37]">Unable to check kitchen access</h1>
        <p className="max-w-md text-sm text-gray-400">Check the connection and retry. If the problem continues, contact a manager.</p>
        <button type="button" disabled={permissionState.isLoading} onClick={() => void permissionState.refresh()} className="rounded-xl bg-[#D4AF37] px-6 py-3 text-sm font-black text-[#121212] disabled:opacity-50">
          {permissionState.isLoading ? tr('loading') : tr('retry')}
        </button>
      </div>
    </IpadShell>;
  }

  // Authenticated → show POS App
  return (
    <PosCurrencyContext.Provider value={displaySettings}>
    <IpadShell
      isOnline={isOnline}
      lang={lang}
      setLang={setLang}
      enabledLanguages={enabledLanguages}
      onLogout={handleLogout}
      onLock={lockTerminal}
      onSwitchStaff={adminAccount ? undefined : handleSwitchStaff}
      userEmail={session?.user?.email}
      onOpenProfile={() => setIsProfileOpen(true)}
      terminalContext={terminalContext}
      staffName={profile?.name}
      shiftStatus={canAccessCashShift ? activeShift?.status || 'No open shift' : 'Staff session active'}
      onCurrentShift={!adminAccount && hasEffectivePermission('cash.shift.view') ? () => setCurrentScreen('cashShift') : undefined}
    >
      {/* Screen 1: Welcome Screen */}
      {currentScreen === 'welcome' && (
        <WelcomeScreen
          onStartOrder={handleStartOrder}
          profile={profile}
          terminalContext={terminalContext}
          isOnline={isOnline}
          restaurantName={displaySettings?.restaurantInfo?.restaurantName}
          onOpenKitchen={() => setCurrentScreen('kitchen')}
          onOpenReadyToServe={() => setCurrentScreen('readyToServe')}
          onOpenReports={() => setCurrentScreen('reports')}
          onOpenTables={() => setCurrentScreen('tableManagement')}
          onOpenUnpaidOrders={() => setCurrentScreen('unpaidOrders')}
          onOpenCashShift={() => setCurrentScreen('cashShift')}
          onOpenProducts={() => {
            globalThis.history?.replaceState(null, '', '/admin#admin/products');
            setCurrentScreen('admin');
          }}
          onOpenAdmin={() => {
            globalThis.history?.replaceState(null, '', '/admin#admin/dashboard');
            setCurrentScreen('admin');
          }}
          canStartOrder={canStartOrder}
          orderSetupIncomplete={orderSetupIncomplete}
          canAccessKitchen={canAccessKitchen}
          canAccessReadyToServe={canAccessReadyToServe}
          canAccessReports={canAccessReports}
          canAccessTables={canAccessTables}
          canAccessUnpaidOrders={canAccessUnpaidOrders}
          canAccessCashShift={canAccessCashShift}
          canManageProducts={canManageProducts}
          canAccessAdmin={canAccessAdmin}
          lang={lang}
          setLang={setLang}
          enabledLanguages={enabledLanguages}
          installPrompt={installPrompt}
          handleInstallPwa={handleInstallPwa}
        />
      )}
      {orderContextError && <PosMessageDialog title="Unable to complete action" message={orderContextError} error onClose={() => setOrderContextError('')} />}
      {currentScreen === 'cashShift' && canAccessCashShift && <CashShiftScreen onBack={() => setCurrentScreen('welcome')} canMoveCash={canMoveCash} canOpen={hasEffectivePermission('cash.shift.open')} canClose={hasEffectivePermission('cash.shift.close')} canOpenDrawer={hasEffectivePermission('cash.drawer.open')} staffName={profile?.name} terminalId={terminalContext?.terminalId} terminalContext={terminalContext} />}

      {/* Screen 2: Menu Home Screen */}
      {currentScreen === 'menu' && (
        <MenuHomeScreen
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          cart={cart}
          activeOrder={activeOrder}
          orderHistory={orderHistory}
          operationError={orderSubmitError}
          onOpenCustomization={handleOpenCustomization}
          onCheckout={handleCheckoutFromMenu}
          diningMode={diningMode}
          selectedTable={selectedTableLabel}
          lang={lang}
          onChangeTable={handleChangeTable}
          onDashboard={handleReturnToDashboard}
        />
      )}

      {/* Screen 4: Shopping Cart & Order Review Screen */}
      {currentScreen === 'cartReview' && (
        <CartReviewScreen
          cart={cart}
          orderHistory={orderHistory}
          onChangeQuantity={handleChangeCartQuantity}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={handleClearCart}
          onBackToMenu={() => setCurrentScreen('menu')}
          onOpenCustomization={handleOpenCustomization}
          onReviewOrder={handleReviewOrder}
          submitError={orderSubmitError}
          takeawayPackaging={takeawayPackaging}
          onTakeawayPackagingChange={setTakeawayPackaging}
          diningMode={diningMode}
          selectedTable={selectedTableLabel}
          isAddOn={Boolean(activeOrder?.id && activeOrder.status !== 'DRAFT')}
          authoritativeBillTotal={authoritativeTotal}
          activeOrder={activeOrder}
          onApplyVoucher={applyVoucher}
          onRemoveVoucher={removeVoucher}
          canApplyVoucher={canApplyVoucher}
          lang={lang}
        />
      )}

      {currentScreen === 'orderReview' && (
        <ReviewOrderScreen
          cart={cart}
          activeOrder={activeOrder}
          diningMode={diningMode}
          selectedTable={selectedTableLabel}
          isAddOn={Boolean(activeOrder?.id && activeOrder.status !== 'DRAFT')}
          isSending={isSendingOrder}
          submitError={orderSubmitError}
          takeawayPackaging={takeawayPackaging}
          onTakeawayPackagingChange={setTakeawayPackaging}
          onEdit={() => setCurrentScreen('cartReview')}
          onConfirm={handleReviewConfirmation}
          lang={lang}
        />
      )}

      {/* Screen 5: Table & Dining Mode Selection Screen */}
      {currentScreen === 'tableSelection' && (
        <TableSelectionScreen
          diningMode={diningMode}
          setDiningMode={setDiningMode}
          selectedTable={selectedTable}
          setSelectedTable={setSelectedTable}
          tables={tables}
          tablesLoading={tablesLoading}
          tablesError={tablesError}
          onBack={() => setCurrentScreen(tableSelectionBackScreen)}
          onContinue={handleOpenOrderContext}
          isOpeningOrder={isOpeningOrder}
          onRefreshTables={async () => { setOrderContextError(''); await refreshTables(); }}
          contextError={orderContextError}
          grandTotal={authoritativeTotal ?? grandTotal}
          takeawayOrders={activeTakeawayOrders}
          takeawayOrdersLoading={unpaidOrdersLoading}
          takeawayOrdersError={unpaidOrdersError}
          onOpenTakeawayOrder={(order) => handleOpenUnpaidOrder(order, 'tableSelection')}
          onCheckOrderStatus={handleCheckTableOrderStatus}
          lang={lang}
        />
      )}

      {/* Screen 6: Payment Method Screen */}
      {currentScreen === 'payment' && canAccessPayments && (
        <PaymentScreen
          orderId={pendingOrder?.id || activeOrder?.id}
          onBack={handleBackFromPayment}
          onPaymentSubmit={handlePayment}
          onApplyVoucher={applyVoucher}
          onRemoveVoucher={removeVoucher}
          canApplyVoucher={canApplyVoucher}
          lang={lang}
        />
      )}

      {currentScreen === 'splitBill' && canAccessPayments && splitBillOrderId && (
        <SplitBillScreen orderId={splitBillOrderId} onBack={() => setCurrentScreen('orderDetail')} onDone={handleSplitBillDone} lang={lang} />
      )}

      {currentScreen === 'paymentConfirmation' && paymentConfirmation && (
        <PaymentConfirmationScreen
          confirmation={paymentConfirmation}
          onDone={handlePaymentConfirmationDone}
          lang={lang}
        />
      )}

      {currentScreen === 'kitchen' && canAccessKitchen && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <KitchenScreen role={profile.role} canManageKitchen={hasEffectivePermission('order.kitchen.manage')} onBack={() => setCurrentScreen('welcome')} lang={lang} />
        </Suspense>
      )}

      {currentScreen === 'readyToServe' && canAccessReadyToServe && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <ReadyToServeScreen onBack={() => setCurrentScreen('welcome')} lang={lang} />
        </Suspense>
      )}

      {currentScreen === 'reports' && canAccessReports && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <ReportsScreen onBack={() => setCurrentScreen('welcome')} lang={lang} />
        </Suspense>
      )}

      {currentScreen === 'tableManagement' && canAccessTables && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <TableManagementScreen role={profile.role} canManage={hasEffectivePermission('table.manage')} onBack={() => setCurrentScreen('welcome')} lang={lang} />
        </Suspense>
      )}

      {currentScreen === 'unpaidOrders' && canAccessUnpaidOrders && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <UnpaidOrdersScreen onBack={() => setCurrentScreen('welcome')} onOpenOrder={handleOpenUnpaidOrder} lang={lang} />
        </Suspense>
      )}

      {currentScreen === 'admin' && canAccessAdmin && (
        <Suspense fallback={<OperationalScreenLoader lang={lang} />}>
          <AdminShell
            key={`${profile.id}:${profile.company_id}:${permissionState.permissions.join(',')}`}
            role={profile.role}
            permissions={permissionState.permissions}
            profile={profile}
            onProfileUpdated={() => refetchProfile({ background: true })}
            onLogout={handleLogout}
            setLang={setLang}
            enabledLanguages={enabledLanguages}
            onSwitchStaff={handleSwitchStaff}
            onBack={handleSwitchStaff}
            lang={lang}
          />
        </Suspense>
      )}

      {currentScreen === 'orderDetail' && activeOrder?.id && (
        <OrderDetailScreen
          orderId={activeOrder.id}
          canAddItems={Boolean(pendingOrder) && canStartOrder}
          canPay={Boolean(pendingOrder) && canAccessPayments}
          onBack={() => setCurrentScreen(orderDetailBackScreen)}
          onAddItems={handleAddItems}
          onPayment={handleProceedToPayment}
          onSplitBill={handleOpenSplitBill}
          lang={lang}
        />
      )}

      {/* Screen 7: Order Confirmation & Live Status Screen */}
      {currentScreen === 'orderStatus' && activeOrder && (
        <OrderStatusScreen
          orderData={activeOrder}
          notice={orderNotice}
          onResetOrder={handleResetOrder}
          onAddItems={handleAddItems}
          onProceedToPayment={handleProceedToPayment}
          canAddItems={Boolean(pendingOrder)}
          canPay={Boolean(pendingOrder) && canAccessPayments}
          diningMode={diningMode}
          selectedTable={selectedTableLabel}
          lang={lang}
        />
      )}

      {/* Screen 3: Product Customization Modal Overlay */}
      {activeCustomization.isOpen && (
        <CustomizationModal
          dish={activeCustomization.dish}
          existingCartItem={activeCustomization.existingCartItem}
          cartItemIndex={activeCustomization.cartItemIndex}
          onSave={handleSaveCustomization}
          onClose={handleCloseCustomization}
          lang={lang}
          diningMode={diningMode}
        />
      )}

      {/* Profile Modal Overlay */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        onLogout={handleLogout}
        lang={lang}
      />
      {signOutBlocked && <ActiveShiftDialog lang={lang} onDismiss={() => { setSignOutBlocked(false); setIsProfileOpen(false); }} onCloseShift={hasEffectivePermission('cash.shift.view') ? () => { setSignOutBlocked(false); setIsProfileOpen(false); setCurrentScreen('cashShift'); } : undefined} />}
    </IpadShell>
    </PosCurrencyContext.Provider>
  );
}
