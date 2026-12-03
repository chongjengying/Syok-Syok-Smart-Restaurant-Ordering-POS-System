export const LANGUAGE_STORAGE_KEY = 'pos.language';
export const SUPPORTED_LANGUAGES = ['en', 'zh', 'ms'];
export const LANGUAGE_LABELS = {
  en: 'English',
  zh: '简体中文',
  ms: 'Bahasa Melayu',
};

export function getStoredLanguage() {
  const storedLanguage = globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY);
  return SUPPORTED_LANGUAGES.includes(storedLanguage) ? storedLanguage : 'en';
}

export function getCurrentLanguage() {
  if (typeof document !== 'undefined') {
    const htmlLanguage = document.documentElement?.dataset?.language;
    if (SUPPORTED_LANGUAGES.includes(htmlLanguage)) return htmlLanguage;
  }
  return getStoredLanguage();
}

export const translations = {
  en: {
    // Welcome Screen
    welcomeTitle: "Ready for service",
    welcomeSubtitle: "Choose an operation to begin.",
    startOrder: "START ORDER",
    language: "Language",
    
    // Header & Navigation
    searchPlaceholder: "Search Food...",
    dineIn: "Dine In",
    takeaway: "Takeaway",
    table: "Table",
    popular: "Popular",
    mains: "Mains",
    drinks: "Drinks",
    desserts: "Desserts",
    promos: "Promos",
    
    // Dish & Cart UI
    add: "+ Add",
    addToOrder: "Add to Order",
    myOrder: "MY ORDER",
    subtotal: "Subtotal",
    sst: "SST (6%)",
    serviceCharge: "Service Charge",
    total: "TOTAL",
    checkout: "CHECKOUT",
    emptyCart: "Your cart is empty",
    emptyCartSub: "Select dishes from the menu to start your fine dining experience.",
    backToMenu: "Back to Menu",
    
    // Customization Modal
    portionSize: "Portion Size",
    regular: "Regular",
    large: "Large",
    addOns: "Add-ons",
    specialRequest: "Special Request",
    specialPlaceholder: "E.g. Extra hot, allergies, no pepper...",
    addToCartBtn: "ADD TO CART",
    editItemBtn: "UPDATE ITEM",
    lessOil: "Less Oil",
    noOnions: "No Onions",
    sauceOnSide: "Sauce on Side",
    extraSpicy: "Extra Spicy",
    
    // Order Review Screen
    itemsReview: "ITEMS REVIEW",
    orderSummary: "ORDER SUMMARY",
    confirmAndPay: "CONFIRM & PAY",
    edit: "Edit",
    delete: "Delete",
    clearCart: "Clear Cart",
    
    // Dining Mode & Table Selection
    selectDiningOption: "SELECT DINING OPTION",
    chooseTable: "Choose Your Table",
    vacant: "VACANT",
    selected: "SELECTED",
    occupied: "OCCUPIED",
    proceedToPayment: "PROCEED TO PAYMENT",
    
    // Payment Method Screen
    selectPaymentMethod: "SELECT PAYMENT METHOD",
    cardPayment: "Credit / Debit Card",
    cardDesc: "Visa, Mastercard, MyDebit",
    eWallet: "E-Wallet",
    eWalletDesc: "GrabPay, Touch 'n Go, QR Pay",
    counterPayment: "Pay at Counter",
    counterDesc: "Pay cash or card to cashier",
    tapCardInstruction: "PLEASE TAP OR INSERT CARD ON TERMINAL BELOW",
    paymentVerified: "Payment Verified Successfully!",
    
    // Live Order Status Screen
    orderReceived: "ORDER RECEIVED SUCCESSFULLY!",
    orderNumberLabel: "YOUR ORDER NUMBER IS",
    statusPlaced: "Order Placed",
    statusPreparing: "Preparing",
    statusReady: "Ready",
    estimatedWait: "Estimated Waiting Time",
    mins: "Mins",
    items: "Items",
    printReceipt: "PRINT RECEIPT",
    done: "DONE / NEW ORDER",
    
    // PWA & Network Status
    onlineStatus: "Online",
    offlineStatus: "Offline",
    installPwa: "Install iPad POS App"
  },
  
  zh: {
    // Welcome Screen
    welcomeTitle: "准备开始营业",
    welcomeSubtitle: "请选择需要执行的操作。",
    startOrder: "开始点餐",
    language: "语言",
    
    // Header & Navigation
    searchPlaceholder: "搜索美食...",
    dineIn: "堂食",
    takeaway: "外带",
    table: "桌号",
    popular: "🔥 热门推荐",
    mains: "主菜",
    drinks: "饮品",
    desserts: "甜品",
    promos: "优惠促销",
    
    // Dish & Cart UI
    add: "+ 添加",
    addToOrder: "加入订单",
    myOrder: "我的已选",
    subtotal: "小计",
    sst: "SST 服务税 (6%)",
    serviceCharge: "服务费",
    total: "总计",
    checkout: "去结算",
    emptyCart: "购物车空空如也",
    emptyCartSub: "请从菜单中选择精致美馔，开启您的美食之旅。",
    backToMenu: "返回菜单",
    
    // Customization Modal
    portionSize: "份量选择",
    regular: "标准份",
    large: "大份",
    addOns: "加配选项",
    specialRequest: "特殊要求",
    specialPlaceholder: "例如：少油、不放洋葱、酱汁另放...",
    addToCartBtn: "加入购物车",
    editItemBtn: "更新此项",
    lessOil: "少油",
    noOnions: "不加洋葱",
    sauceOnSide: "酱汁另放",
    extraSpicy: "加辣",
    
    // Order Review Screen
    itemsReview: "已选美馔确认",
    orderSummary: "费用明细",
    confirmAndPay: "确认并支付",
    edit: "修改",
    delete: "删除",
    clearCart: "清空",
    
    // Dining Mode & Table Selection
    selectDiningOption: "选择用餐方式",
    chooseTable: "选择您的餐桌",
    vacant: "空休闲",
    selected: "已选择",
    occupied: "使用中",
    proceedToPayment: "继续支付",
    
    // Payment Method Screen
    selectPaymentMethod: "选择支付方式",
    cardPayment: "信用卡 / 借记卡",
    cardDesc: "Visa, Mastercard, MyDebit",
    eWallet: "电子钱包",
    eWalletDesc: "GrabPay, Touch 'n Go, 扫码支付",
    counterPayment: "柜台结账",
    counterDesc: "前往柜台支付现金或刷卡",
    tapCardInstruction: "请在下方终端刷卡、插卡或感应支付",
    paymentVerified: "支付成功验证完成！",
    
    // Live Order Status Screen
    orderReceived: "订单已成功提交！",
    orderNumberLabel: "您的取餐/用餐编号",
    statusPlaced: "已接单",
    statusPreparing: "出厨准备中",
    statusReady: "美馔已齐",
    estimatedWait: "预计等待时间",
    mins: "分钟",
    items: "项美食",
    printReceipt: "打印收据",
    done: "完成 / 新订单",
    
    // PWA & Network Status
    onlineStatus: "在线",
    offlineStatus: "离线",
    installPwa: "安装 iPad POS 应用"
  },
  
  ms: {
    // Welcome Screen
    welcomeTitle: "Sedia untuk berkhidmat",
    welcomeSubtitle: "Pilih operasi untuk bermula.",
    startOrder: "MULA PESANAN",
    language: "Bahasa",
    
    // Header & Navigation
    searchPlaceholder: "Cari Makanan...",
    dineIn: "Makan Di Sini",
    takeaway: "Bawa Pulang",
    table: "Meja",
    popular: "🔥 Popular",
    mains: "Hidangan Utama",
    drinks: "Minuman",
    desserts: "Pencuci Mulut",
    promos: "Promosi",
    
    // Dish & Cart UI
    add: "+ Tambah",
    addToOrder: "Tambah Pesanan",
    myOrder: "PESANAN SAYA",
    subtotal: "Jumlah Kecil",
    sst: "SST (6%)",
    serviceCharge: "Caj Perkhidmatan",
    total: "JUMLAH KESELURUHAN",
    checkout: "BAYAR SEKARANG",
    emptyCart: "Troli anda kosong",
    emptyCartSub: "Sila pilih hidangan daripada menu untuk memulakan pesanan anda.",
    backToMenu: "Kembali ke Menu",
    
    // Customization Modal
    portionSize: "Saiz Hidangan",
    regular: "Biasa",
    large: "Besar",
    addOns: "Tambah-pilihan",
    specialRequest: "Permintaan Khas",
    specialPlaceholder: "Cth. Kurang minyak, tiada bawang...",
    addToCartBtn: "TAMBAH KE TROLI",
    editItemBtn: "KEMAS KINI ITEM",
    lessOil: "Kurang Minyak",
    noOnions: "Tiada Bawang",
    sauceOnSide: "Sos Di Tepi",
    extraSpicy: "Lebih Pedas",
    
    // Order Review Screen
    itemsReview: "SEMAKAN ITEM",
    orderSummary: "RINGKASAN PESANAN",
    confirmAndPay: "SAHKAN & BAYAR",
    edit: "Edit",
    delete: "Padam",
    clearCart: "Kosongkan",
    
    // Dining Mode & Table Selection
    selectDiningOption: "PILIH CARA MAKAN",
    chooseTable: "Pilih Meja Anda",
    vacant: "KOSONG",
    selected: "DIPILIH",
    occupied: "DIDUDUKI",
    proceedToPayment: "TERUSKAN KE PEMBAYARAN",
    
    // Payment Method Screen
    selectPaymentMethod: "PILIH KAEDAH PEMBAYARAN",
    cardPayment: "Kad Kredit / Debit",
    cardDesc: "Visa, Mastercard, MyDebit",
    eWallet: "E-Dompet",
    eWalletDesc: "GrabPay, Touch 'n Go, Imbas QR",
    counterPayment: "Bayar di Kaunter",
    counterDesc: "Bayar tunai kepada juruwang",
    tapCardInstruction: "SILA SENTUH ATAU MASUKKAN KAD PADA TERMINAL",
    paymentVerified: "Pembayaran Berjaya Disahkan!",
    
    // Live Order Status Screen
    orderReceived: "PESANAN BERJAYA DITERIMA!",
    orderNumberLabel: "NOMBOR PESANAN ANDA",
    statusPlaced: "Diterima",
    statusPreparing: "Sedang Disediakan",
    statusReady: "Sedia Hidang",
    estimatedWait: "Masa Menunggu Anggaran",
    mins: "Minit",
    items: "Item",
    printReceipt: "CETAK RESIT",
    done: "SELESAI / PESANAN BARU",
    
    // PWA & Network Status
    onlineStatus: "Dalam Talian",
    offlineStatus: "Luar Talian",
    installPwa: "Pasang Aplikasi iPad POS"
  }
};

// Shared operational copy. Keeping this in one dictionary prevents individual
// POS screens from silently falling back to hardcoded English.
const operationalCopy = {
  en: {
    dashboard: 'Dashboard', refresh: 'Refresh', loading: 'Loading…', retry: 'Retry', cancel: 'Cancel', save: 'Save', back: 'Back',
    loadingTerminal: 'Loading Terminal…', terminalUnavailable: 'Terminal access unavailable', signOut: 'Sign out',
    profile: 'Profile', lockTerminal: 'Lock Terminal', viewProfile: 'View Profile', canvasMode: 'iPad Canvas Mode:', landscapeMode: 'iPad Landscape @2x',
    kitchenQueue: 'Kitchen Queue', loadingKitchen: 'Loading persisted kitchen orders…', noKitchenOrders: 'No active kitchen orders',
    order: 'Order', orderNumber: 'Order #{number}', tableNumber: 'Table {number}', takeawayPickup: 'Takeaway Pickup',
    round: 'ROUND {number}', addOnRound: 'ADD-ON • ROUND {number}', takeawayBadge: '🥡 TAKEAWAY', kitchenPending: 'KITCHEN PENDING',
    preparingElapsed: 'Preparing {time}', readyFront: 'Ready for front-of-house', waitingStart: 'Waiting to start', updating: 'UPDATING…',
    start: 'START', ready: 'READY', request: 'Request: {request}', packaging: 'Packaging',
    readyServeCollect: 'Ready to Serve / Collect', loadingReady: 'Loading ready orders…', noReadyOrders: 'No orders are ready to serve',
    packWithOrder: 'Pack with order', collecting: 'COLLECTING…', serving: 'SERVING…', markCollected: 'MARK COLLECTED', markServed: 'MARK SERVED',
    dailySales: 'Daily Sales', from: 'From', to: 'To', paidOrders: 'Paid orders', netPaid: 'Net paid',
    loadingReport: 'Loading report…', noSales: 'No paid sales for this date range.', paidAt: 'Paid at', method: 'Method', mode: 'Mode', amount: 'Amount',
    reviewOrder: 'Review Order', orderDestination: 'Order destination', addOnRoundLabel: 'ADD-ON ROUND', tax: 'Tax', totalPreview: 'Total preview',
    takeawayPackaging: 'Takeaway Packaging', packagingHelp: 'Select what the kitchen must pack with this order.', edit: 'Edit', processing: 'Processing…',
    continuePay: 'Continue to Pay', sendOrder: 'Send Order', authoritativeNotice: 'Product availability and final prices are validated again by Supabase during submission.',
    takeawayPaymentNotice: 'Payment submits the order to the kitchen.', dineInSubmitNotice: 'Confirming sends these items to the kitchen.',
    orderRounds: 'Order Rounds', discount: 'Discount', pay: 'Pay', addItems: 'Add Items', unsentPayment: 'Send or remove all draft items before payment.',
    payment: 'Payment', loadingOrder: 'Loading authoritative order…', orderNotFound: 'Order was not found.', choosePayment: 'Choose payment method', loadingMethods: 'Loading methods…',
    cash: 'Cash', card: 'Card', paymentMethodUnavailable: 'Provider not configured', cashReceived: 'Cash received', change: 'Change', receivedInsufficient: 'Received amount must cover the total.',
    confirmPayment: 'Confirm Payment', recordingPayment: 'Recording payment…', paySubmitTakeaway: 'Pay & Submit Takeaway', paymentDbNotice: 'The database validates the final amount inside complete_payment().',
    paymentConfirmed: 'Payment Confirmed', fulfillmentContinues: 'Payment is persisted. Kitchen preparation and serving will continue.', paymentPersisted: 'The payment and completed order are persisted in Supabase.',
    paymentNumber: 'Payment number', paymentMethod: 'Payment method', totalPaid: 'Total paid', received: 'Received', done: 'Done', printReceipt: 'Print Receipt',
    unpaidOrders: 'Unpaid Orders', loadingUnpaid: 'Loading unpaid orders…', noUnpaid: 'No unpaid orders', unpaid: 'UNPAID', viewOrder: 'View Order',
    tableOperations: 'Table Operations', loadingTables: 'Loading tables…', noTables: 'No restaurant tables are configured.', noActiveOrder: 'No active order',
    reserve: 'Reserve', releaseReservation: 'Release Reservation', cleaningComplete: 'Cleaning Complete', startCleaning: 'Start Cleaning', move: 'Move', outOfService: 'Out of Service', restore: 'Restore',
    moveOrder: 'Move Order', destinationHelp: 'The source table will enter CLEANING. The destination will become OCCUPIED atomically.', noDestination: 'No destination table is available.',
    productImageUnavailable: 'Product image unavailable', categories: 'Categories', loadingCategories: 'Loading categories…', allProducts: 'All Products',
    loadingProducts: 'Loading products…', noProductsCategory: 'No products available in this category', noProducts: 'No products available', soldOut: 'Sold Out', price: 'Price',
    changeTable: 'Change', newAddOnRound: 'New Add-On Round', readOnlyRounds: 'Read-only · will not be sent again', newItemsRound: 'New items this round',
    startTakeaway: 'Start a New Takeaway Order', temporaryTakeaway: 'Temporary Takeaway Tables', temporaryTakeawayHelp: 'Open an existing takeaway order here. It disappears after payment.',
    loadingTakeaway: 'Loading takeaway orders…', noTakeaway: 'No active unpaid takeaway orders', noTakeawayHelp: 'New takeaway orders will appear here after being sent.', takeawayTable: 'Takeaway Table', itemCount: '{count} items',
    startTakeawayOrder: 'Start Takeaway Order', startNewBill: 'Start New Table Bill', openTableOrder: 'Open Table Order', startTableOrder: 'Start Table Order',
    orderInProgress: 'ORDER IN PROGRESS', currentUnpaidTotal: 'Current unpaid total', viewBillPay: 'View Bill / Pay',
    loadingOrderDetails: 'Loading order details from Supabase…', roundsHelp: 'Every round belongs to this single bill. Submitted items are never resent.',
    noPersistedItems: 'No persisted order items were returned.', grandTotal: 'GRAND TOTAL', thankYou: 'Thank you for dining with us!', paymentStatus: 'Payment status: {status}', printThermal: 'Print Thermal Receipt',
    loginTitle: 'Welcome Back', loginSubtitle: 'Sign in to access your terminal', signupTitle: 'Create Terminal Account', signupSubtitle: 'Register a new terminal operator account',
    fullName: 'Full Name', email: 'Email Address', password: 'Password', signingIn: 'Signing In…', creatingAccount: 'Creating Account…', signIn: 'SIGN IN', register: 'REGISTER ACCOUNT', securedAuth: 'Secured with Supabase Authentication',
    saveChanges: 'SAVE CHANGES', saving: 'Saving…', logout: 'LOG OUT', phoneNumber: 'Phone Number', username: 'Username',
    screenLoadError: 'The POS screen could not load', screenLoadHelp: 'A cached or incompatible interface module caused a runtime error.', reloadApp: 'Reload App',
  },
  zh: {
    dashboard: '仪表板', refresh: '刷新', loading: '加载中…', retry: '重试', cancel: '取消', save: '保存', back: '返回',
    loadingTerminal: '终端加载中…', terminalUnavailable: '终端访问不可用', signOut: '退出登录', profile: '个人资料', lockTerminal: '锁定终端', viewProfile: '查看个人资料', canvasMode: 'iPad 画布模式：', landscapeMode: 'iPad 横屏 @2x',
    kitchenQueue: '厨房队列', loadingKitchen: '正在加载厨房订单…', noKitchenOrders: '暂无厨房订单', order: '订单', orderNumber: '订单 #{number}', tableNumber: '餐桌 {number}', takeawayPickup: '外带取餐',
    round: '第 {number} 轮', addOnRound: '加单 · 第 {number} 轮', takeawayBadge: '🥡 外带', kitchenPending: '等待厨房接单', preparingElapsed: '制作中 {time}', readyFront: '可交由前厅', waitingStart: '等待开始', updating: '更新中…', start: '开始', ready: '已备妥', request: '要求：{request}', packaging: '包装用品',
    readyServeCollect: '待上菜 / 待取餐', loadingReady: '正在加载待上菜订单…', noReadyOrders: '暂无待上菜订单', packWithOrder: '随餐包装', collecting: '取餐处理中…', serving: '上菜处理中…', markCollected: '标记已取餐', markServed: '标记已上菜',
    dailySales: '每日销售', from: '从', to: '至', paidOrders: '已付款订单', netPaid: '实收', loadingReport: '报表加载中…', noSales: '此日期范围内没有已付款销售。', paidAt: '付款时间', method: '方式', mode: '类型', amount: '金额',
    reviewOrder: '检查订单', orderDestination: '订单目的地', addOnRoundLabel: '加单轮次', tax: '税费', totalPreview: '预计总额', takeawayPackaging: '外带包装', packagingHelp: '选择厨房需随订单包装的用品。', edit: '修改', processing: '处理中…', continuePay: '继续付款', sendOrder: '发送订单', authoritativeNotice: '提交时，Supabase 会再次验证商品供应状态与最终价格。', takeawayPaymentNotice: '付款后订单将发送至厨房。', dineInSubmitNotice: '确认后这些商品将发送至厨房。',
    orderRounds: '订单轮次', discount: '折扣', pay: '付款', addItems: '添加商品', unsentPayment: '付款前请发送或移除所有草稿商品。', payment: '付款', loadingOrder: '正在加载正式订单…', orderNotFound: '找不到订单。', choosePayment: '选择付款方式', loadingMethods: '正在加载付款方式…', cash: '现金', card: '银行卡', paymentMethodUnavailable: '付款服务尚未配置', cashReceived: '收到现金', change: '找零', receivedInsufficient: '收款金额必须不少于总额。', confirmPayment: '确认付款', recordingPayment: '正在记录付款…', paySubmitTakeaway: '付款并提交外带订单', paymentDbNotice: '数据库会在 complete_payment() 内验证最终金额。',
    paymentConfirmed: '付款已确认', fulfillmentContinues: '付款已保存，厨房制作与上菜流程将继续。', paymentPersisted: '付款及已完成订单已保存至 Supabase。', paymentNumber: '付款编号', paymentMethod: '付款方式', totalPaid: '已付总额', received: '实收', done: '完成', printReceipt: '打印收据',
    unpaidOrders: '未付款订单', loadingUnpaid: '正在加载未付款订单…', noUnpaid: '暂无未付款订单', unpaid: '未付款', viewOrder: '查看订单', tableOperations: '餐桌管理', loadingTables: '正在加载餐桌…', noTables: '尚未设置餐桌。', noActiveOrder: '无进行中订单', reserve: '预留', releaseReservation: '取消预留', cleaningComplete: '清洁完成', startCleaning: '开始清洁', move: '转桌', outOfService: '停用', restore: '恢复', moveOrder: '转移订单', destinationHelp: '原桌将进入清洁状态，目标桌会自动变为使用中。', noDestination: '没有可用的目标餐桌。',
    productImageUnavailable: '商品图片不可用', categories: '分类', loadingCategories: '正在加载分类…', allProducts: '全部商品', loadingProducts: '正在加载商品…', noProductsCategory: '此分类暂无商品', noProducts: '暂无商品', soldOut: '售罄', price: '价格', changeTable: '更换', newAddOnRound: '新增加单轮次', readOnlyRounds: '仅供查看 · 不会重复发送', newItemsRound: '本轮新增商品',
    startTakeaway: '开始新的外带订单', temporaryTakeaway: '临时外带订单', temporaryTakeawayHelp: '在此打开现有外带订单，付款后会消失。', loadingTakeaway: '正在加载外带订单…', noTakeaway: '暂无未付款外带订单', noTakeawayHelp: '新外带订单发送后会显示在这里。', takeawayTable: '外带订单', itemCount: '{count} 项', startTakeawayOrder: '开始外带订单', startNewBill: '开始新账单', openTableOrder: '打开餐桌订单', startTableOrder: '开始餐桌订单',
    orderInProgress: '订单进行中', currentUnpaidTotal: '当前未付款总额', viewBillPay: '查看账单 / 付款', loadingOrderDetails: '正在从 Supabase 加载订单详情…', roundsHelp: '所有轮次属于同一账单，已提交商品不会重复发送。', noPersistedItems: '没有返回已保存的订单商品。', grandTotal: '总计', thankYou: '感谢您的光临！', paymentStatus: '付款状态：{status}', printThermal: '打印热敏收据',
    loginTitle: '欢迎回来', loginSubtitle: '登录以使用终端', signupTitle: '创建终端账户', signupSubtitle: '注册新的终端操作员账户', fullName: '姓名', email: '电子邮件', password: '密码', signingIn: '登录中…', creatingAccount: '创建账户中…', signIn: '登录', register: '注册账户', securedAuth: '由 Supabase 身份验证保护', saveChanges: '保存更改', saving: '保存中…', logout: '退出登录', phoneNumber: '电话号码', username: '用户名', screenLoadError: 'POS 页面无法加载', screenLoadHelp: '缓存或不兼容的界面模块导致运行错误。', reloadApp: '重新加载应用',
  },
  ms: {
    dashboard: 'Papan Pemuka', refresh: 'Muat Semula', loading: 'Memuatkan…', retry: 'Cuba Lagi', cancel: 'Batal', save: 'Simpan', back: 'Kembali',
    loadingTerminal: 'Terminal Sedang Dimuatkan…', terminalUnavailable: 'Akses terminal tidak tersedia', signOut: 'Log keluar', profile: 'Profil', lockTerminal: 'Kunci Terminal', viewProfile: 'Lihat Profil', canvasMode: 'Mod Kanvas iPad:', landscapeMode: 'Landskap iPad @2x',
    kitchenQueue: 'Barisan Dapur', loadingKitchen: 'Memuatkan pesanan dapur…', noKitchenOrders: 'Tiada pesanan dapur aktif', order: 'Pesanan', orderNumber: 'Pesanan #{number}', tableNumber: 'Meja {number}', takeawayPickup: 'Pengambilan Bawa Pulang',
    round: 'PUSINGAN {number}', addOnRound: 'TAMBAHAN • PUSINGAN {number}', takeawayBadge: '🥡 BAWA PULANG', kitchenPending: 'MENUNGGU DAPUR', preparingElapsed: 'Sedang disediakan {time}', readyFront: 'Sedia untuk bahagian hadapan', waitingStart: 'Menunggu untuk dimulakan', updating: 'MENGEMAS KINI…', start: 'MULA', ready: 'SEDIA', request: 'Permintaan: {request}', packaging: 'Pembungkusan',
    readyServeCollect: 'Sedia Dihidang / Diambil', loadingReady: 'Memuatkan pesanan sedia…', noReadyOrders: 'Tiada pesanan sedia untuk dihidang', packWithOrder: 'Bungkus bersama pesanan', collecting: 'MENGAMBIL…', serving: 'MENGHIDANG…', markCollected: 'TANDA DIAMBIL', markServed: 'TANDA DIHIDANG',
    dailySales: 'Jualan Harian', from: 'Dari', to: 'Hingga', paidOrders: 'Pesanan dibayar', netPaid: 'Bayaran bersih', loadingReport: 'Memuatkan laporan…', noSales: 'Tiada jualan berbayar untuk julat tarikh ini.', paidAt: 'Dibayar pada', method: 'Kaedah', mode: 'Mod', amount: 'Jumlah',
    reviewOrder: 'Semak Pesanan', orderDestination: 'Destinasi pesanan', addOnRoundLabel: 'PUSINGAN TAMBAHAN', tax: 'Cukai', totalPreview: 'Pratonton jumlah', takeawayPackaging: 'Pembungkusan Bawa Pulang', packagingHelp: 'Pilih item yang perlu dibungkus oleh dapur.', edit: 'Edit', processing: 'Memproses…', continuePay: 'Teruskan Bayaran', sendOrder: 'Hantar Pesanan', authoritativeNotice: 'Ketersediaan produk dan harga akhir disahkan semula oleh Supabase semasa penghantaran.', takeawayPaymentNotice: 'Bayaran akan menghantar pesanan ke dapur.', dineInSubmitNotice: 'Pengesahan menghantar item ini ke dapur.',
    orderRounds: 'Pusingan Pesanan', discount: 'Diskaun', pay: 'Bayar', addItems: 'Tambah Item', unsentPayment: 'Hantar atau buang semua item draf sebelum bayaran.', payment: 'Bayaran', loadingOrder: 'Memuatkan pesanan rasmi…', orderNotFound: 'Pesanan tidak ditemui.', choosePayment: 'Pilih kaedah bayaran', loadingMethods: 'Memuatkan kaedah…', cash: 'Tunai', card: 'Kad', paymentMethodUnavailable: 'Penyedia belum dikonfigurasi', cashReceived: 'Tunai diterima', change: 'Baki', receivedInsufficient: 'Jumlah diterima mesti mencukupi.', confirmPayment: 'Sahkan Bayaran', recordingPayment: 'Merekod bayaran…', paySubmitTakeaway: 'Bayar & Hantar Bawa Pulang', paymentDbNotice: 'Pangkalan data mengesahkan jumlah akhir dalam complete_payment().',
    paymentConfirmed: 'Bayaran Disahkan', fulfillmentContinues: 'Bayaran disimpan. Penyediaan dapur dan hidangan akan diteruskan.', paymentPersisted: 'Bayaran dan pesanan lengkap disimpan dalam Supabase.', paymentNumber: 'Nombor bayaran', paymentMethod: 'Kaedah bayaran', totalPaid: 'Jumlah dibayar', received: 'Diterima', done: 'Selesai', printReceipt: 'Cetak Resit',
    unpaidOrders: 'Pesanan Belum Dibayar', loadingUnpaid: 'Memuatkan pesanan belum dibayar…', noUnpaid: 'Tiada pesanan belum dibayar', unpaid: 'BELUM DIBAYAR', viewOrder: 'Lihat Pesanan', tableOperations: 'Operasi Meja', loadingTables: 'Memuatkan meja…', noTables: 'Tiada meja restoran dikonfigurasi.', noActiveOrder: 'Tiada pesanan aktif', reserve: 'Tempah', releaseReservation: 'Lepaskan Tempahan', cleaningComplete: 'Pembersihan Selesai', startCleaning: 'Mula Membersih', move: 'Pindah', outOfService: 'Tidak Beroperasi', restore: 'Pulihkan', moveOrder: 'Pindah Pesanan', destinationHelp: 'Meja asal akan menjadi PEMBERSIHAN dan meja destinasi menjadi DIDUDUKI secara atomik.', noDestination: 'Tiada meja destinasi tersedia.',
    productImageUnavailable: 'Imej produk tidak tersedia', categories: 'Kategori', loadingCategories: 'Memuatkan kategori…', allProducts: 'Semua Produk', loadingProducts: 'Memuatkan produk…', noProductsCategory: 'Tiada produk dalam kategori ini', noProducts: 'Tiada produk tersedia', soldOut: 'Habis Dijual', price: 'Harga', changeTable: 'Tukar', newAddOnRound: 'Pusingan Tambahan Baharu', readOnlyRounds: 'Baca sahaja · tidak akan dihantar semula', newItemsRound: 'Item baharu pusingan ini',
    startTakeaway: 'Mulakan Pesanan Bawa Pulang', temporaryTakeaway: 'Meja Bawa Pulang Sementara', temporaryTakeawayHelp: 'Buka pesanan bawa pulang sedia ada di sini. Ia hilang selepas bayaran.', loadingTakeaway: 'Memuatkan pesanan bawa pulang…', noTakeaway: 'Tiada pesanan bawa pulang belum dibayar', noTakeawayHelp: 'Pesanan bawa pulang baharu akan muncul selepas dihantar.', takeawayTable: 'Meja Bawa Pulang', itemCount: '{count} item', startTakeawayOrder: 'Mulakan Pesanan Bawa Pulang', startNewBill: 'Mulakan Bil Meja Baharu', openTableOrder: 'Buka Pesanan Meja', startTableOrder: 'Mulakan Pesanan Meja',
    orderInProgress: 'PESANAN SEDANG BERJALAN', currentUnpaidTotal: 'Jumlah semasa belum dibayar', viewBillPay: 'Lihat Bil / Bayar', loadingOrderDetails: 'Memuatkan butiran pesanan daripada Supabase…', roundsHelp: 'Setiap pusingan berada dalam satu bil. Item dihantar tidak akan dihantar semula.', noPersistedItems: 'Tiada item pesanan tersimpan dikembalikan.', grandTotal: 'JUMLAH BESAR', thankYou: 'Terima kasih kerana makan bersama kami!', paymentStatus: 'Status bayaran: {status}', printThermal: 'Cetak Resit Termal',
    loginTitle: 'Selamat Kembali', loginSubtitle: 'Log masuk untuk mengakses terminal', signupTitle: 'Cipta Akaun Terminal', signupSubtitle: 'Daftar akaun operator terminal baharu', fullName: 'Nama Penuh', email: 'Alamat E-mel', password: 'Kata Laluan', signingIn: 'Sedang Log Masuk…', creatingAccount: 'Mencipta Akaun…', signIn: 'LOG MASUK', register: 'DAFTAR AKAUN', securedAuth: 'Dilindungi dengan Pengesahan Supabase', saveChanges: 'SIMPAN PERUBAHAN', saving: 'Menyimpan…', logout: 'LOG KELUAR', phoneNumber: 'Nombor Telefon', username: 'Nama Pengguna', screenLoadError: 'Skrin POS tidak dapat dimuatkan', screenLoadHelp: 'Modul antara muka cache atau tidak serasi menyebabkan ralat.', reloadApp: 'Muat Semula Aplikasi',
  },
};

for (const language of Object.keys(operationalCopy)) {
  Object.assign(translations[language], operationalCopy[language]);
}

Object.assign(translations.en, {
  verifyEmailTitle: 'Step 1 — Verify email', verifyEmailSubtitle: 'Confirm your email to continue securely', verifyEmailRequired: 'Check your email', verifyEmailInstructions: 'Check for a confirmation link or request another email. If your email is already verified, continue to sign in.', verificationResent: 'If the address is eligible, a confirmation email has been sent.', continueToSignIn: 'Continue to sign in', useAnotherEmail: 'Use another email address',
  registerTab: 'REGISTER', loginRequired: 'Please enter both email and password.', nameRequired: 'Please enter your name.', passwordLength: 'Password must be at least 8 characters long.', accountCreated: 'Registration successful. Check your email to confirm the account, then wait for administrator activation.', unexpectedRetry: 'An unexpected error occurred. Please try again.',
  emailRequired: 'Please enter your email address.', confirmPassword: 'Confirm Password', passwordMismatch: 'Passwords do not match.', forgotPassword: 'Forgot password?', forgotPasswordTitle: 'Reset Your Password', forgotPasswordSubtitle: 'We will email you a secure reset link', sendResetLink: 'SEND RESET LINK', passwordResetSent: 'If an account exists for this email, a reset link has been sent.', backToSignIn: 'Back to sign in', resendConfirmation: 'Resend confirmation email', confirmationResent: 'Confirmation email sent. Please check your inbox.', resetPasswordTitle: 'Choose a New Password', resetPasswordSubtitle: 'Enter and confirm your new password', updatePassword: 'UPDATE PASSWORD', passwordUpdated: 'Password updated successfully.', sending: 'Sending…',
  staffPendingActivation: 'Registration successful. Your email account is valid, but POS access is awaiting administrator activation.', staffAccessDisabled: 'This staff account is {status}. Contact an administrator for assistance.',
  staffAccounts: 'Staff Accounts', staffAccountsHelp: 'Review registration status, assign roles, and control terminal access.', staffLoadFailed: 'Unable to load staff accounts.', staffSaveFailed: 'Unable to update staff access.', staffAccessSaved: 'Staff access updated successfully.', noStaffAccounts: 'No staff accounts found.', unnamedStaff: 'Unnamed staff', you: 'YOU', adminStaffSecurityNotice: 'Only administrators can change staff roles and account status. Your own access cannot be changed here.',
  profileLoadFailed: 'Failed to load profile details.', profileLoadUnexpected: 'An unexpected error occurred while loading profile.', fullNameRequired: 'Full Name is required.', usernameRequired: 'Username is required.', profileUpdated: 'Profile updated successfully!', profileSaveUnexpected: 'An unexpected error occurred while updating profile.',
  fineDiningTerminal: 'Fine Dining POS Terminal v2.4', activeKitchenPaymentWarning: 'Kitchen rounds are still waiting, preparing, or ready to serve. I confirm this final payment completes only this bill. Kitchen fulfillment continues and the occupied table may start a separate new bill.', paidKitchenNotice: 'The bill is completed, but its active kitchen rounds remain visible until served. The dine-in table stays occupied and can start a separate new bill; paid items cannot be edited or reused.',
  takeawayStartHelp: 'Use the button below to create a separate temporary pickup order.', openCount: '{count} OPEN', paidNewBill: 'PAID · NEW BILL AVAILABLE', checkFoodStatus: 'Check {number} food status',
  selectOrderTable: 'Select Order Type & Table', guests: '{count} guests', opened: 'Opened {date}', occupiedNoBill: 'No unpaid bill · a new bill may be started, or cleaning can begin after kitchen fulfillment.', confirmOutOfService: 'Mark this table out of service? It will be unavailable for new orders.', confirmCleaned: 'Confirm this table has been cleaned and is ready for guests?', confirmStartCleaning: 'Start cleaning this served table now?', moveConfirm: 'Move {order} to table {table}?',
  customization: 'Customization', basePrice: 'Base Price', chefNote: "Chef's Note", chefNoteText: 'All meals are prepared fresh to order using the finest ingredients.', itemService: 'Item service', packTakeaway: '🥡 Pack as Takeaway', serveDineIn: 'Serve Dine-In', required: 'Required', chooseRange: 'Choose {min}-{max}', included: 'Included', selectMinimum: 'Select at least {count} option before adding this item.', submittedReadOnly: 'Already submitted items are read-only and will not be sent again.', itemsUpper: '{count} ITEMS', unit: 'unit', portion: 'Portion', previewOnly: 'Preview only', currentDatabaseBill: 'Current database bill', reviewAddOn: 'Review Add-on Items',
  editOrder: 'Edit Order', specialNote: 'Special Note', noSpecialNote: 'No special note',
});
Object.assign(translations.zh, {
  verifyEmailTitle: '第 1 步 — 验证邮箱', verifyEmailSubtitle: '验证邮箱后即可安全继续', verifyEmailRequired: '请检查邮箱', verifyEmailInstructions: '请查收确认链接或请求重新发送邮件。如果邮箱已验证，请继续登录。', verificationResent: '如果该邮箱符合条件，确认邮件已发送。', continueToSignIn: '继续登录', useAnotherEmail: '使用其他邮箱',
  registerTab: '注册', loginRequired: '请输入电子邮件和密码。', nameRequired: '请输入姓名。', passwordLength: '密码必须至少为 8 个字符。', accountCreated: '注册成功。请检查电子邮件并确认账户，然后等待管理员启用。', unexpectedRetry: '发生意外错误，请重试。',
  emailRequired: '请输入电子邮件。', confirmPassword: '确认密码', passwordMismatch: '两次输入的密码不一致。', forgotPassword: '忘记密码？', forgotPasswordTitle: '重置密码', forgotPasswordSubtitle: '我们会发送安全的重置链接到您的邮箱', sendResetLink: '发送重置链接', passwordResetSent: '如果该邮箱存在账户，重置链接已发送。', backToSignIn: '返回登录', resendConfirmation: '重新发送确认邮件', confirmationResent: '确认邮件已发送，请检查收件箱。', resetPasswordTitle: '设置新密码', resetPasswordSubtitle: '输入并确认新密码', updatePassword: '更新密码', passwordUpdated: '密码更新成功。', sending: '发送中…',
  staffPendingActivation: '注册成功。您的邮箱账户有效，但 POS 访问权限仍待管理员启用。', staffAccessDisabled: '此员工账户状态为 {status}。请联系管理员。',
  staffAccounts: '员工账户', staffAccountsHelp: '检查注册状态、分配角色并管理终端访问。', staffLoadFailed: '无法加载员工账户。', staffSaveFailed: '无法更新员工权限。', staffAccessSaved: '员工权限已成功更新。', noStaffAccounts: '没有员工账户。', unnamedStaff: '未命名员工', you: '本人', adminStaffSecurityNotice: '只有管理员可以更改员工角色和账户状态，不能在此修改自己的权限。',
  profileLoadFailed: '无法加载个人资料。', profileLoadUnexpected: '加载个人资料时发生意外错误。', fullNameRequired: '姓名为必填项。', usernameRequired: '用户名为必填项。', profileUpdated: '个人资料更新成功！', profileSaveUnexpected: '更新个人资料时发生意外错误。',
  fineDiningTerminal: '精品餐饮 POS 终端 v2.4', activeKitchenPaymentWarning: '厨房轮次仍在等待、制作或待上菜。我确认此最终付款只完成当前账单；厨房履单会继续，使用中的餐桌可以开始另一张新账单。', paidKitchenNotice: '账单已完成，但进行中的厨房轮次会保留至上菜。堂食餐桌保持使用中并可开始新账单；已付款商品不可编辑或重复使用。',
  takeawayStartHelp: '使用下方按钮创建独立的临时取餐订单。', openCount: '{count} 个进行中', paidNewBill: '已付款 · 可开新账单', checkFoodStatus: '查看 {number} 餐点状态',
  selectOrderTable: '选择订单类型与餐桌', guests: '{count} 位客人', opened: '开单时间 {date}', occupiedNoBill: '没有未付款账单 · 可开始新账单，或在厨房履单后开始清洁。', confirmOutOfService: '确定停用此餐桌吗？停用后无法接收新订单。', confirmCleaned: '确认餐桌已清洁并可接待客人吗？', confirmStartCleaning: '现在开始清洁此餐桌吗？', moveConfirm: '将 {order} 转移至餐桌 {table}？',
  customization: '商品定制', basePrice: '基础价格', chefNote: '厨师提示', chefNoteText: '所有餐点均按单新鲜制作，并采用优质食材。', itemService: '商品服务方式', packTakeaway: '🥡 外带包装', serveDineIn: '堂食上菜', required: '必选', chooseRange: '选择 {min}-{max} 项', included: '已包含', selectMinimum: '添加商品前请至少选择 {count} 项。', submittedReadOnly: '已提交商品仅供查看，不会重复发送。', itemsUpper: '{count} 项', unit: '份', portion: '份量', previewOnly: '仅供预览', currentDatabaseBill: '当前数据库账单', reviewAddOn: '检查加单商品',
  editOrder: '修改订单', specialNote: '特别备注', noSpecialNote: '无特别备注',
});
Object.assign(translations.ms, {
  verifyEmailTitle: 'Langkah 1 — Sahkan e-mel', verifyEmailSubtitle: 'Sahkan e-mel untuk meneruskan dengan selamat', verifyEmailRequired: 'Semak e-mel anda', verifyEmailInstructions: 'Semak pautan pengesahan atau minta e-mel baharu. Jika e-mel anda sudah disahkan, teruskan untuk log masuk.', verificationResent: 'Jika alamat layak, e-mel pengesahan telah dihantar.', continueToSignIn: 'Teruskan ke log masuk', useAnotherEmail: 'Gunakan alamat e-mel lain',
  registerTab: 'DAFTAR', loginRequired: 'Sila masukkan e-mel dan kata laluan.', nameRequired: 'Sila masukkan nama anda.', passwordLength: 'Kata laluan mestilah sekurang-kurangnya 8 aksara.', accountCreated: 'Pendaftaran berjaya. Sahkan akaun melalui e-mel, kemudian tunggu pengaktifan pentadbir.', unexpectedRetry: 'Ralat tidak dijangka berlaku. Sila cuba lagi.',
  emailRequired: 'Sila masukkan alamat e-mel.', confirmPassword: 'Sahkan Kata Laluan', passwordMismatch: 'Kata laluan tidak sepadan.', forgotPassword: 'Lupa kata laluan?', forgotPasswordTitle: 'Tetapkan Semula Kata Laluan', forgotPasswordSubtitle: 'Kami akan menghantar pautan selamat melalui e-mel', sendResetLink: 'HANTAR PAUTAN', passwordResetSent: 'Jika akaun wujud untuk e-mel ini, pautan tetapan semula telah dihantar.', backToSignIn: 'Kembali ke log masuk', resendConfirmation: 'Hantar semula e-mel pengesahan', confirmationResent: 'E-mel pengesahan dihantar. Sila semak peti masuk.', resetPasswordTitle: 'Pilih Kata Laluan Baharu', resetPasswordSubtitle: 'Masukkan dan sahkan kata laluan baharu', updatePassword: 'KEMAS KINI KATA LALUAN', passwordUpdated: 'Kata laluan berjaya dikemas kini.', sending: 'Menghantar…',
  staffPendingActivation: 'Pendaftaran berjaya. Akaun e-mel anda sah, tetapi akses POS masih menunggu pengaktifan pentadbir.', staffAccessDisabled: 'Akaun kakitangan ini berstatus {status}. Hubungi pentadbir untuk bantuan.',
  staffAccounts: 'Akaun Kakitangan', staffAccountsHelp: 'Semak status pendaftaran, tetapkan peranan dan kawal akses terminal.', staffLoadFailed: 'Akaun kakitangan tidak dapat dimuatkan.', staffSaveFailed: 'Akses kakitangan tidak dapat dikemas kini.', staffAccessSaved: 'Akses kakitangan berjaya dikemas kini.', noStaffAccounts: 'Tiada akaun kakitangan.', unnamedStaff: 'Kakitangan tanpa nama', you: 'ANDA', adminStaffSecurityNotice: 'Hanya pentadbir boleh menukar peranan dan status akaun. Akses anda sendiri tidak boleh diubah di sini.',
  profileLoadFailed: 'Gagal memuatkan butiran profil.', profileLoadUnexpected: 'Ralat tidak dijangka berlaku semasa memuatkan profil.', fullNameRequired: 'Nama Penuh diperlukan.', usernameRequired: 'Nama Pengguna diperlukan.', profileUpdated: 'Profil berjaya dikemas kini!', profileSaveUnexpected: 'Ralat tidak dijangka berlaku semasa mengemas kini profil.',
  fineDiningTerminal: 'Terminal POS Santapan Mewah v2.4', activeKitchenPaymentWarning: 'Pusingan dapur masih menunggu, disediakan atau sedia dihidang. Saya mengesahkan bayaran akhir ini hanya melengkapkan bil ini; pemenuhan dapur diteruskan dan meja boleh memulakan bil baharu.', paidKitchenNotice: 'Bil selesai, tetapi pusingan dapur aktif kekal kelihatan sehingga dihidang. Meja kekal diduduki dan boleh memulakan bil baharu; item dibayar tidak boleh diedit atau digunakan semula.',
  takeawayStartHelp: 'Gunakan butang di bawah untuk mencipta pesanan pengambilan sementara.', openCount: '{count} DIBUKA', paidNewBill: 'DIBAYAR · BIL BAHARU TERSEDIA', checkFoodStatus: 'Semak status makanan {number}',
  selectOrderTable: 'Pilih Jenis Pesanan & Meja', guests: '{count} tetamu', opened: 'Dibuka {date}', occupiedNoBill: 'Tiada bil belum dibayar · bil baharu boleh dimulakan atau pembersihan boleh bermula selepas dapur selesai.', confirmOutOfService: 'Tandakan meja ini tidak beroperasi? Ia tidak tersedia untuk pesanan baharu.', confirmCleaned: 'Sahkan meja ini telah dibersihkan dan sedia untuk tetamu?', confirmStartCleaning: 'Mulakan pembersihan meja ini sekarang?', moveConfirm: 'Pindah {order} ke meja {table}?',
  customization: 'Penyesuaian', basePrice: 'Harga Asas', chefNote: 'Nota Cef', chefNoteText: 'Semua hidangan disediakan segar mengikut pesanan menggunakan bahan berkualiti.', itemService: 'Servis item', packTakeaway: '🥡 Bungkus Bawa Pulang', serveDineIn: 'Hidang Makan Di Sini', required: 'Diperlukan', chooseRange: 'Pilih {min}-{max}', included: 'Termasuk', selectMinimum: 'Pilih sekurang-kurangnya {count} pilihan sebelum menambah item.', submittedReadOnly: 'Item yang dihantar adalah baca sahaja dan tidak akan dihantar semula.', itemsUpper: '{count} ITEM', unit: 'unit', portion: 'Saiz', previewOnly: 'Pratonton sahaja', currentDatabaseBill: 'Bil pangkalan data semasa', reviewAddOn: 'Semak Item Tambahan',
  editOrder: 'Edit Pesanan', specialNote: 'Nota Khas', noSpecialNote: 'Tiada nota khas',
});

Object.assign(translations.en, {
  languageName: 'English', diningInHelp: 'Enjoy food prepared and served directly at your designated table', takeawayHelp: 'Packed carefully in eco-friendly thermal takeaway packaging',
  loadingTablesExtended: 'Loading restaurant tables...', unableToLoadTables: 'Unable to load tables: {error}', noRestaurantTables: 'No active restaurant tables are configured.',
  paidStatusLine: 'paid · {status}', notePrefix: 'Note: {note}', sentAt: 'Sent {date}', loadingBackendOrder: 'Loading the persisted order from the backend...',
  backendRefreshFailed: 'The order was placed, but the latest backend details could not be refreshed.', backendOrderSynced: 'Persisted order synced from the backend',
  dineInDraftPaymentWarning: 'Dine-in draft items must be submitted before payment.', orderNotPayableState: 'This order cannot be paid in its current state: {status} / {paymentStatus}.',
  currentSubmittedOrderLocked: 'The current submitted order must remain on its existing table. Reopen that table to add items.', selectTableBeforeContinuing: 'Select a table before continuing.',
  tableUnavailableForOrdering: 'This table is not available for ordering.', paymentRoleRequired: 'A cashier, manager or administrator must complete payment.',
  noActiveProgressOrder: 'This table does not have an active order in progress to check.', qrPayment: 'QR Payment', ewalletPayment: 'E-Wallet',
  terminalBadge: 'Restaurant POS', appBrand: 'AURA POS', appBrandSubtitle: 'Fine Dining', footerVersion: 'Restaurant POS',
  footerKitchenConnected: 'Kitchen Live Connected', footerTouchOptimized: 'Touch Screen Optimized (48pt+)', unpaidOrderAction: 'Unpaid Orders', salesReports: 'Sales Reports',
  transactionDetails: 'Transaction Details', transactionLoadFailed: 'Unable to load transaction details.', actions: 'Actions', view: 'View', close: 'Close', status: 'Status', items: 'Items',
  dailySalesSummary: 'Daily Sales Summary', productSalesReport: 'Product Sales Report', productReportDateHelp: 'Required date range · finalized paid orders by Malaysia business date', dailyReportDateHelp: 'Payment transactions within the selected date range', productsSold: 'Products Sold', unitsSold: 'Units Sold', productGrossSales: 'Product Gross Sales', loadingProductReport: 'Loading product sales report...', noProductSales: 'No finalized product sales were found for this date range.', productCode: 'Product Code', product: 'Product', category: 'Category', quantitySold: 'Quantity Sold', orderCount: 'Order Count', averagePrice: 'Average Price', grossSales: 'Gross Sales',
  splitBill: 'Split Bill', configureSplit: 'Configure Split', splitEqually: 'Split Equally', splitByItem: 'Split by Item', numberOfBills: 'Number of Bills', bill: 'Bill', createBills: 'Create Bills', selectBill: 'Select a Bill', mixedPayment: 'Mixed Payment', remainingAmount: 'Remaining', paid: 'Paid', paymentExceedsBalance: 'Payment cannot exceed the remaining balance.',
  orderTotal: 'Order Total', alreadyPaid: 'Already Paid', remainingBalance: 'Remaining Balance', splitModeFULL: 'Pay Full', splitModeEQUAL: 'Equal', splitModeAMOUNT: 'Amount', splitModeITEM: 'Items', payFullRemaining: 'Pay the full remaining balance', paymentAmount: 'Payment amount', numberOfPeople: 'Number of people', personNumber: 'Person {number}', createEqualSplit: 'Create Equal Split', quantityRemaining: '{count} remaining', selectedTotal: 'Selected total', exactAmountDefault: 'Exact amount by default', reviewPayment: 'Review Payment', paymentHistory: 'Payment History', noPaymentsRecorded: 'No successful payments recorded.', billFullyPaid: 'This order is fully paid.', splitType: 'Split type', remainingBefore: 'Remaining before payment', remainingAfter: 'Remaining after payment', payRemaining: 'Pay Remaining', selectPaymentMethod: 'Select an available payment method.', selectEqualPart: 'Select the equal share being paid.', positivePaymentRequired: 'Enter or select an amount greater than zero.', paymentSummaryFailed: 'Unable to load the payment summary.', splitCreateFailed: 'Unable to create the equal split.', splitPaymentFailed: 'Unable to record the split payment.', receipt: 'Receipt', paymentReceipt: 'Payment Receipt', cashier: 'Cashier', dateTime: 'Date / Time',
});
Object.assign(translations.zh, {
  languageName: '简体中文', diningInHelp: '享用直接送至指定餐桌的新鲜餐点', takeawayHelp: '以环保保温外带包装细心打包', loadingTablesExtended: '正在加载餐桌...', unableToLoadTables: '无法加载餐桌：{error}', noRestaurantTables: '没有可用的餐桌配置。',
  paidStatusLine: '已付款 · {status}', notePrefix: '备注：{note}', sentAt: '已发送 {date}', loadingBackendOrder: '正在从后端加载已保存订单...', backendRefreshFailed: '订单已提交，但无法刷新最新后端详情。', backendOrderSynced: '已从后端同步订单',
  dineInDraftPaymentWarning: '堂食草稿商品必须先提交后才能付款。', orderNotPayableState: '此订单当前状态无法付款：{status} / {paymentStatus}。', currentSubmittedOrderLocked: '当前已提交订单必须保留在原餐桌。请重新打开该桌以加单。', selectTableBeforeContinuing: '请先选择餐桌。',
  tableUnavailableForOrdering: '此餐桌当前不可下单。', paymentRoleRequired: '必须由收银员、经理或管理员完成付款。', noActiveProgressOrder: '此餐桌目前没有可查看进度的进行中订单。', qrPayment: '二维码支付', ewalletPayment: '电子钱包',
  terminalBadge: '餐厅 POS', appBrand: 'AURA POS', appBrandSubtitle: '精品餐饮', footerVersion: '餐厅 POS', footerKitchenConnected: '厨房实时连接', footerTouchOptimized: '触控优化（48pt+）', unpaidOrderAction: '未付款订单', salesReports: '销售报表',
  transactionDetails: '交易详情', transactionLoadFailed: '无法加载交易详情。', actions: '操作', view: '查看', close: '关闭', status: '状态', items: '商品',
  dailySalesSummary: '每日销售摘要', productSalesReport: '商品销售报表', productReportDateHelp: '必须选择日期范围 · 按马来西亚营业日统计已完成付款订单', dailyReportDateHelp: '所选日期范围内的付款交易', productsSold: '已售商品种类', unitsSold: '售出数量', productGrossSales: '商品销售总额', loadingProductReport: '正在加载商品销售报表…', noProductSales: '此日期范围内没有已完成的商品销售。', productCode: '商品编号', product: '商品', category: '分类', quantitySold: '售出数量', orderCount: '订单数量', averagePrice: '平均价格', grossSales: '销售总额',
  splitBill: '拆分账单', configureSplit: '配置拆单', splitEqually: '平均拆分', splitByItem: '按商品拆分', numberOfBills: '账单数量', bill: '账单', createBills: '创建账单', selectBill: '选择账单', mixedPayment: '混合付款', remainingAmount: '剩余金额', paid: '已付款', paymentExceedsBalance: '付款金额不能超过剩余余额。',
  orderTotal: '订单总额', alreadyPaid: '已付金额', remainingBalance: '剩余余额', splitModeFULL: '付清余额', splitModeEQUAL: '平均', splitModeAMOUNT: '按金额', splitModeITEM: '按商品', payFullRemaining: '支付全部剩余余额', paymentAmount: '付款金额', numberOfPeople: '人数', personNumber: '第 {number} 位', createEqualSplit: '创建平均拆分', quantityRemaining: '剩余 {count}', selectedTotal: '所选总额', exactAmountDefault: '默认实收金额相同', reviewPayment: '检查付款', paymentHistory: '付款记录', noPaymentsRecorded: '暂无成功付款。', billFullyPaid: '此订单已全额付款。', splitType: '拆分方式', remainingBefore: '付款前余额', remainingAfter: '付款后余额', payRemaining: '支付余额', selectPaymentMethod: '请选择可用付款方式。', selectEqualPart: '请选择当前支付的份额。', positivePaymentRequired: '请输入或选择大于零的金额。', paymentSummaryFailed: '无法加载付款摘要。', splitCreateFailed: '无法创建平均拆分。', splitPaymentFailed: '无法记录拆分付款。', receipt: '收据', paymentReceipt: '付款收据', cashier: '收银员', dateTime: '日期／时间',
});
Object.assign(translations.ms, {
  languageName: 'Bahasa Melayu', diningInHelp: 'Nikmati makanan yang disediakan dan dihidang terus ke meja anda', takeawayHelp: 'Dibungkus rapi menggunakan pembungkusan bawa pulang mesra alam',
  loadingTablesExtended: 'Memuatkan meja restoran...', unableToLoadTables: 'Tidak dapat memuatkan meja: {error}', noRestaurantTables: 'Tiada meja restoran aktif dikonfigurasi.',
  paidStatusLine: 'dibayar · {status}', notePrefix: 'Nota: {note}', sentAt: 'Dihantar {date}', loadingBackendOrder: 'Memuatkan pesanan tersimpan dari backend...', backendRefreshFailed: 'Pesanan telah dibuat, tetapi butiran backend terkini tidak dapat dimuat semula.', backendOrderSynced: 'Pesanan tersimpan diselaraskan dari backend',
  dineInDraftPaymentWarning: 'Item draf makan di sini mesti dihantar sebelum bayaran.', orderNotPayableState: 'Pesanan ini tidak boleh dibayar dalam keadaan semasa: {status} / {paymentStatus}.', currentSubmittedOrderLocked: 'Pesanan yang telah dihantar mesti kekal pada meja asal. Buka semula meja itu untuk menambah item.', selectTableBeforeContinuing: 'Pilih meja sebelum meneruskan.',
  tableUnavailableForOrdering: 'Meja ini tidak tersedia untuk pesanan.', paymentRoleRequired: 'Juruwang, pengurus atau pentadbir mesti melengkapkan bayaran.', noActiveProgressOrder: 'Meja ini tidak mempunyai pesanan aktif yang sedang berjalan untuk diperiksa.', qrPayment: 'Bayaran QR', ewalletPayment: 'E-Dompet',
  terminalBadge: 'POS Restoran', appBrand: 'AURA POS', appBrandSubtitle: 'Santapan Mewah', footerVersion: 'POS Restoran', footerKitchenConnected: 'Dapur Bersambung Langsung', footerTouchOptimized: 'Dioptimumkan untuk Sentuhan (48pt+)', unpaidOrderAction: 'Pesanan Belum Dibayar', salesReports: 'Laporan Jualan',
  transactionDetails: 'Butiran Transaksi', transactionLoadFailed: 'Tidak dapat memuatkan butiran transaksi.', actions: 'Tindakan', view: 'Lihat', close: 'Tutup', status: 'Status', items: 'Item',
  dailySalesSummary: 'Ringkasan Jualan Harian', productSalesReport: 'Laporan Jualan Produk', productReportDateHelp: 'Julat tarikh diperlukan · pesanan berbayar muktamad mengikut hari perniagaan Malaysia', dailyReportDateHelp: 'Transaksi bayaran dalam julat tarikh dipilih', productsSold: 'Produk Terjual', unitsSold: 'Unit Terjual', productGrossSales: 'Jualan Kasar Produk', loadingProductReport: 'Memuatkan laporan jualan produk...', noProductSales: 'Tiada jualan produk muktamad untuk julat tarikh ini.', productCode: 'Kod Produk', product: 'Produk', category: 'Kategori', quantitySold: 'Kuantiti Terjual', orderCount: 'Bilangan Pesanan', averagePrice: 'Harga Purata', grossSales: 'Jualan Kasar',
  splitBill: 'Pecah Bil', configureSplit: 'Konfigurasi Pecahan', splitEqually: 'Pecah Sama Rata', splitByItem: 'Pecah Mengikut Item', numberOfBills: 'Bilangan Bil', bill: 'Bil', createBills: 'Cipta Bil', selectBill: 'Pilih Bil', mixedPayment: 'Bayaran Campuran', remainingAmount: 'Baki', paid: 'Dibayar', paymentExceedsBalance: 'Bayaran tidak boleh melebihi baki.',
  orderTotal: 'Jumlah Pesanan', alreadyPaid: 'Sudah Dibayar', remainingBalance: 'Baki Tertunggak', splitModeFULL: 'Bayar Penuh', splitModeEQUAL: 'Sama Rata', splitModeAMOUNT: 'Amaun', splitModeITEM: 'Item', payFullRemaining: 'Bayar semua baki tertunggak', paymentAmount: 'Amaun bayaran', numberOfPeople: 'Bilangan orang', personNumber: 'Orang {number}', createEqualSplit: 'Cipta Pecahan Sama Rata', quantityRemaining: '{count} berbaki', selectedTotal: 'Jumlah dipilih', exactAmountDefault: 'Amaun tepat secara lalai', reviewPayment: 'Semak Bayaran', paymentHistory: 'Sejarah Bayaran', noPaymentsRecorded: 'Tiada bayaran berjaya direkodkan.', billFullyPaid: 'Pesanan ini telah dibayar penuh.', splitType: 'Jenis pecahan', remainingBefore: 'Baki sebelum bayaran', remainingAfter: 'Baki selepas bayaran', payRemaining: 'Bayar Baki', selectPaymentMethod: 'Pilih kaedah bayaran yang tersedia.', selectEqualPart: 'Pilih bahagian sama rata yang dibayar.', positivePaymentRequired: 'Masukkan atau pilih amaun melebihi sifar.', paymentSummaryFailed: 'Tidak dapat memuatkan ringkasan bayaran.', splitCreateFailed: 'Tidak dapat mencipta pecahan sama rata.', splitPaymentFailed: 'Tidak dapat merekodkan bayaran pecahan.', receipt: 'Resit', paymentReceipt: 'Resit Bayaran', cashier: 'Juruwang', dateTime: 'Tarikh / Masa',
});

Object.assign(translations.en, {
  systemLogoHelp: 'PNG, JPEG, or WebP · maximum 5 MB. Logo failure never blocks POS operation.', systemLogoPreview: 'Restaurant logo preview', systemNoLogo: 'No logo configured', systemUploadReplace: 'Upload / Replace', remove: 'Remove', systemApplicableOrderTypes: 'Applicable Order Types', systemFinancialSnapshotHelp: 'Rates and currency are snapshotted onto each order. Existing paid/completed transactions are never recalculated.', systemTestPrint: 'Test Print', systemAddPrinter: 'Add Printer', systemPrinter: 'Printer', none: 'None', systemCategoriesAssigned: 'Categories Assigned', systemRemoveStation: 'Remove station', systemAddStation: 'Add Station', systemRoutingHelp: 'Routing uses product categories and never clones order items or kitchen batches.', systemNumberingHelp: 'Numbers are issued atomically by PostgreSQL. Issued, cancelled, and refunded numbers are never reused.', systemBackupAuthorityHelp: 'Backups are externally managed. Success is shown only when an authoritative backup record exists in System Health.', systemTestConnection: 'Test Connection', systemSecretsHelp: 'Secrets are server-side only. This page never accepts or returns full credentials.',
  posDashboard: 'POS Dashboard', closeNavigation: 'Close navigation', adminGroupOPERATIONS: 'OPERATIONS', adminGroupCATALOG: 'CATALOG', adminGroupMANAGEMENT: 'MANAGEMENT', adminGroupSYSTEM: 'SYSTEM', adminNav_dashboard: 'Dashboard', adminNav_orders: 'Orders', adminNav_payments: 'Payments', adminNav_tables: 'Tables', adminNav_products: 'Products', adminNav_categories: 'Categories', adminNav_inventory: 'Inventory', adminNav_users: 'Users', adminNav_roles: 'Roles & Permissions', adminNav_reports: 'Reports', adminNav_systemAdministration: 'System Administration', adminNav_systemHealth: 'System Health', adminNav_audit: 'Audit Logs', adminNav_qrSettings: 'DuitNow QR',
  'adminNav_system-administration': 'System Administration', 'adminNav_system-health': 'System Health', 'adminNav_qr-settings': 'DuitNow QR',
  inventory: 'Inventory', inventoryHelp: 'Branch stock levels and immutable movement history.', branch: 'Branch', search: 'Search', lowStockOnly: 'Low stock only', lowStock: 'Low stock', onHand: 'On hand', reorderLevel: 'Reorder level', adjustStock: 'Adjust stock', noInventory: 'No inventory items found.', movementType: 'Movement type', quantityDelta: 'Quantity change', reason: 'Reason', confirm: 'Confirm', inventoryInvalidAdjustment: 'Enter a non-zero quantity and a reason of at least 3 characters.',
  adminMenu: 'Admin menu', adminOffline: 'You are offline. Changes are paused until the connection returns.', adminReconnecting: 'Connection restored. Reconnecting to live services…',
  pagination: 'Pagination', previous: 'Previous', next: 'Next', pageOf: 'Page {page} of {total}',
  systemAdministration: 'SYSTEM ADMINISTRATION', restaurantConfiguration: 'Restaurant Configuration', systemEnvironment: 'Environment', systemRevision: 'Revision', systemAdminEdit: 'ADMIN EDIT', systemReadOnly: 'READ ONLY', systemProductionWarning: 'PRODUCTION CONFIGURATION — changes affect future transactions and devices.',
  systemTabGeneral: 'General', systemTabBranding: 'Branding', systemTabTaxCharges: 'Tax & Charges', systemTabReceipt: 'Receipt', systemTabPrinter: 'Printer', systemTabKitchen: 'Kitchen / KDS', systemTabNumbering: 'Numbering', systemTabRegional: 'Regional', systemTabBackup: 'Backup', systemTabIntegrations: 'Integrations',
  systemTimezone: 'IANA Timezone', systemCurrencyCode: 'Currency Code', systemCurrencySymbol: 'Currency Symbol', systemDecimalPlaces: 'Decimal Places', systemRoundingRule: 'Rounding Rule', systemDefaultLanguage: 'Default Language', systemEnabledLanguages: 'Enabled Languages', systemLanguage_en: 'English', systemLanguage_zh: 'Simplified Chinese', systemLanguage_ms: 'Bahasa Melayu', systemDefault: 'default', systemLanguageHelp: 'Only enabled languages appear on POS language selectors. Change the default language before disabling it.',
  systemUnsavedChanges: 'Unsaved changes', systemTabUnsaved: 'You have unsaved changes in {tab}.', systemTabCurrent: '{tab} settings are up to date.', systemBackupReadOnly: 'Backup details are managed externally and are read only.', systemResetTab: 'Reset {tab}', systemSaveTab: 'Save {tab}', systemUnsavedTabsHelp: 'Unsaved tabs are marked with an amber dot. Save each tab separately before leaving.', retry: 'Retry',
});
Object.assign(translations.zh, {
  systemLogoHelp: '支持 PNG、JPEG 或 WebP，最大 5 MB。标志载入失败不会阻断 POS 营运。', systemLogoPreview: '餐厅标志预览', systemNoLogo: '尚未设置标志', systemUploadReplace: '上传／替换', remove: '移除', systemApplicableOrderTypes: '适用订单类型', systemFinancialSnapshotHelp: '每张订单都会保存当时的费率与货币，已付款或已完成交易绝不重新计算。', systemTestPrint: '测试打印', systemAddPrinter: '新增打印机', systemPrinter: '打印机', none: '无', systemCategoriesAssigned: '已分配分类', systemRemoveStation: '移除工作站', systemAddStation: '新增工作站', systemRoutingHelp: '路由依照商品分类处理，不会复制订单商品或厨房批次。', systemNumberingHelp: '编号由 PostgreSQL 原子签发；已签发、取消或退款的编号绝不重复使用。', systemBackupAuthorityHelp: '备份由外部系统管理；只有 System Health 存在权威记录时才显示成功。', systemTestConnection: '测试连接', systemSecretsHelp: '密钥只在服务器配置，本页面不会接收或返回完整凭证。',
  posDashboard: 'POS 主面板', closeNavigation: '关闭导航', adminGroupOPERATIONS: '营运', adminGroupCATALOG: '商品目录', adminGroupMANAGEMENT: '管理', adminGroupSYSTEM: '系统', adminNav_dashboard: '总览', adminNav_orders: '订单', adminNav_payments: '付款', adminNav_tables: '餐桌', adminNav_products: '商品', adminNav_categories: '分类', adminNav_inventory: '库存', adminNav_users: '用户', adminNav_roles: '角色与权限', adminNav_reports: '报表', adminNav_systemAdministration: '系统管理', adminNav_systemHealth: '系统健康', adminNav_audit: '审计日志', adminNav_qrSettings: 'DuitNow 二维码',
  'adminNav_system-administration': '系统管理', 'adminNav_system-health': '系统健康', 'adminNav_qr-settings': 'DuitNow 二维码',
  inventory: '库存管理', inventoryHelp: '查看各分店库存及不可篡改的库存变动记录。', branch: '分店', search: '搜索', lowStockOnly: '只显示低库存', lowStock: '低库存', onHand: '现有库存', reorderLevel: '补货警戒线', adjustStock: '调整库存', noInventory: '没有库存记录。', movementType: '变动类型', quantityDelta: '数量变化', reason: '原因', confirm: '确认', inventoryInvalidAdjustment: '请输入非零数量及至少 3 个字符的原因。',
  adminMenu: '管理菜单', adminOffline: '目前处于离线状态。恢复连接前不会提交任何更改。', adminReconnecting: '网络已恢复，正在重新连接实时服务…',
  pagination: '分页导航', previous: '上一页', next: '下一页', pageOf: '第 {page} 页，共 {total} 页',
  systemAdministration: '系统管理', restaurantConfiguration: '餐厅系统配置', systemEnvironment: '环境', systemRevision: '版本', systemAdminEdit: '管理员可编辑', systemReadOnly: '只读', systemProductionWarning: '生产环境配置——更改将影响之后的交易和设备。',
  systemTabGeneral: '基本资料', systemTabBranding: '品牌', systemTabTaxCharges: '税务与服务费', systemTabReceipt: '收据', systemTabPrinter: '打印机', systemTabKitchen: '厨房 / KDS', systemTabNumbering: '编号规则', systemTabRegional: '区域与语言', systemTabBackup: '备份', systemTabIntegrations: '集成服务',
  systemTimezone: 'IANA 时区', systemCurrencyCode: '货币代码', systemCurrencySymbol: '货币符号', systemDecimalPlaces: '小数位数', systemRoundingRule: '舍入规则', systemDefaultLanguage: '默认语言', systemEnabledLanguages: '启用的语言', systemLanguage_en: '英文', systemLanguage_zh: '简体中文', systemLanguage_ms: '马来文', systemDefault: '默认', systemLanguageHelp: 'POS 语言选择器只显示已启用的语言。若要停用当前默认语言，请先更换默认语言。',
  systemUnsavedChanges: '未保存的更改', systemTabUnsaved: '{tab}有尚未保存的更改。', systemTabCurrent: '{tab}设置已是最新。', systemBackupReadOnly: '备份资料由外部系统管理，仅供查看。', systemResetTab: '重置{tab}', systemSaveTab: '保存{tab}', systemUnsavedTabsHelp: '有未保存更改的分页会显示琥珀色圆点。离开前请分别保存每个分页。', retry: '重试',
});
Object.assign(translations.ms, {
  systemLogoHelp: 'PNG, JPEG atau WebP · maksimum 5 MB. Kegagalan logo tidak menyekat operasi POS.', systemLogoPreview: 'Pratonton logo restoran', systemNoLogo: 'Tiada logo dikonfigurasi', systemUploadReplace: 'Muat Naik / Ganti', remove: 'Alih Keluar', systemApplicableOrderTypes: 'Jenis Pesanan Berkenaan', systemFinancialSnapshotHelp: 'Kadar dan mata wang disimpan pada setiap pesanan. Transaksi dibayar atau selesai tidak dikira semula.', systemTestPrint: 'Uji Cetakan', systemAddPrinter: 'Tambah Pencetak', systemPrinter: 'Pencetak', none: 'Tiada', systemCategoriesAssigned: 'Kategori Ditugaskan', systemRemoveStation: 'Alih keluar stesen', systemAddStation: 'Tambah Stesen', systemRoutingHelp: 'Penghalaan menggunakan kategori produk dan tidak menyalin item pesanan atau kelompok dapur.', systemNumberingHelp: 'Nombor dikeluarkan secara atomik oleh PostgreSQL dan tidak pernah digunakan semula.', systemBackupAuthorityHelp: 'Sandaran diuruskan secara luaran. Kejayaan hanya dipaparkan apabila rekod berwibawa wujud dalam System Health.', systemTestConnection: 'Uji Sambungan', systemSecretsHelp: 'Rahsia hanya dikonfigurasi pada pelayan. Halaman ini tidak menerima atau memulangkan kelayakan penuh.',
  posDashboard: 'Papan Pemuka POS', closeNavigation: 'Tutup navigasi', adminGroupOPERATIONS: 'OPERASI', adminGroupCATALOG: 'KATALOG', adminGroupMANAGEMENT: 'PENGURUSAN', adminGroupSYSTEM: 'SISTEM', adminNav_dashboard: 'Papan Pemuka', adminNav_orders: 'Pesanan', adminNav_payments: 'Bayaran', adminNav_tables: 'Meja', adminNav_products: 'Produk', adminNav_categories: 'Kategori', adminNav_inventory: 'Inventori', adminNav_users: 'Pengguna', adminNav_roles: 'Peranan & Kebenaran', adminNav_reports: 'Laporan', adminNav_systemAdministration: 'Pentadbiran Sistem', adminNav_systemHealth: 'Kesihatan Sistem', adminNav_audit: 'Log Audit', adminNav_qrSettings: 'QR DuitNow',
  'adminNav_system-administration': 'Pentadbiran Sistem', 'adminNav_system-health': 'Kesihatan Sistem', 'adminNav_qr-settings': 'QR DuitNow',
  inventory: 'Inventori', inventoryHelp: 'Paras stok cawangan dan sejarah pergerakan yang tidak boleh diubah.', branch: 'Cawangan', search: 'Cari', lowStockOnly: 'Stok rendah sahaja', lowStock: 'Stok rendah', onHand: 'Stok semasa', reorderLevel: 'Paras pesanan semula', adjustStock: 'Laras stok', noInventory: 'Tiada rekod inventori.', movementType: 'Jenis pergerakan', quantityDelta: 'Perubahan kuantiti', reason: 'Sebab', confirm: 'Sahkan', inventoryInvalidAdjustment: 'Masukkan kuantiti bukan sifar dan sebab sekurang-kurangnya 3 aksara.',
  adminMenu: 'Menu pentadbir', adminOffline: 'Anda di luar talian. Perubahan dijeda sehingga sambungan kembali.', adminReconnecting: 'Sambungan dipulihkan. Menyambung semula perkhidmatan langsung…',
  pagination: 'Navigasi halaman', previous: 'Sebelumnya', next: 'Seterusnya', pageOf: 'Halaman {page} daripada {total}',
  systemAdministration: 'PENTADBIRAN SISTEM', restaurantConfiguration: 'Konfigurasi Restoran', systemEnvironment: 'Persekitaran', systemRevision: 'Semakan', systemAdminEdit: 'EDIT PENTADBIR', systemReadOnly: 'BACA SAHAJA', systemProductionWarning: 'KONFIGURASI PRODUKSI — perubahan akan menjejaskan transaksi dan peranti akan datang.',
  systemTabGeneral: 'Umum', systemTabBranding: 'Penjenamaan', systemTabTaxCharges: 'Cukai & Caj', systemTabReceipt: 'Resit', systemTabPrinter: 'Pencetak', systemTabKitchen: 'Dapur / KDS', systemTabNumbering: 'Penomboran', systemTabRegional: 'Wilayah & Bahasa', systemTabBackup: 'Sandaran', systemTabIntegrations: 'Integrasi',
  systemTimezone: 'Zon Waktu IANA', systemCurrencyCode: 'Kod Mata Wang', systemCurrencySymbol: 'Simbol Mata Wang', systemDecimalPlaces: 'Tempat Perpuluhan', systemRoundingRule: 'Peraturan Pembundaran', systemDefaultLanguage: 'Bahasa Lalai', systemEnabledLanguages: 'Bahasa Diaktifkan', systemLanguage_en: 'Bahasa Inggeris', systemLanguage_zh: 'Bahasa Cina Ringkas', systemLanguage_ms: 'Bahasa Melayu', systemDefault: 'lalai', systemLanguageHelp: 'Hanya bahasa yang diaktifkan dipaparkan pada pemilih bahasa POS. Tukar bahasa lalai sebelum menyahaktifkannya.',
  systemUnsavedChanges: 'Perubahan belum disimpan', systemTabUnsaved: 'Anda mempunyai perubahan belum disimpan dalam {tab}.', systemTabCurrent: 'Tetapan {tab} adalah terkini.', systemBackupReadOnly: 'Butiran sandaran diuruskan secara luaran dan hanya boleh dibaca.', systemResetTab: 'Tetap Semula {tab}', systemSaveTab: 'Simpan {tab}', systemUnsavedTabsHelp: 'Tab dengan perubahan belum disimpan ditandai titik ambar. Simpan setiap tab secara berasingan sebelum keluar.', retry: 'Cuba Lagi',
});

// Dashboard receipts include tax and service charge; refunds use their refund date.
Object.assign(translations.en, {
  dashboardNetReceipts: 'Net receipts after refunds',
  dashboardReceiptsToday: 'Today · includes tax and service charge; refunds by refund date',
  dashboardReceiptsPeriod: 'Selected period · includes tax and service charge; refunds by refund date',
});
Object.assign(translations.zh, {
  dashboardNetReceipts: '退款后净收款',
  dashboardReceiptsToday: '今天 · 含税及服务费；退款按退款日期计入',
  dashboardReceiptsPeriod: '所选期间 · 含税及服务费；退款按退款日期计入',
});
Object.assign(translations.ms, {
  dashboardNetReceipts: 'Terimaan bersih selepas bayaran balik',
  dashboardReceiptsToday: 'Hari ini · termasuk cukai dan caj perkhidmatan; bayaran balik mengikut tarikh bayaran balik',
  dashboardReceiptsPeriod: 'Tempoh dipilih · termasuk cukai dan caj perkhidmatan; bayaran balik mengikut tarikh bayaran balik',
});

Object.assign(translations.en, { paymentMethodUnavailable: 'Unavailable. Use cash.' });
Object.assign(translations.zh, { paymentMethodUnavailable: '暂不可用，请使用现金。' });
Object.assign(translations.ms, { paymentMethodUnavailable: 'Tidak tersedia. Gunakan tunai.' });

export function translate(language, key, variables = {}) {
  const template = translations[language]?.[key] ?? translations.en[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (_, name) => String(variables[name] ?? `{${name}}`));
}

const systemLabels={
 'Restaurant Name':['Restaurant Name','餐厅名称','Nama Restoran'],'Legal Company Name':['Legal Company Name','公司法定名称','Nama Syarikat Sah'],'Registration Number':['Registration Number','公司注册号','Nombor Pendaftaran'],'Tax Registration Number':['Tax Registration Number','税务登记号','Nombor Pendaftaran Cukai'],'Phone Number':['Phone Number','电话号码','Nombor Telefon'],Email:['Email','电子邮件','E-mel'],Website:['Website','网站','Laman Web'],'Address Line 1':['Address Line 1','地址第一行','Alamat Baris 1'],'Address Line 2':['Address Line 2','地址第二行','Alamat Baris 2'],City:['City','城市','Bandar'],State:['State','州属','Negeri'],Postcode:['Postcode','邮政编码','Poskod'],Country:['Country','国家','Negara'],'Branch Name':['Branch Name','分店名称','Nama Cawangan'],'Branch Code':['Branch Code','分店代码','Kod Cawangan'],
 'Tax Enabled':['Tax Enabled','启用税项','Cukai Diaktifkan'],'Tax Name':['Tax Name','税项名称','Nama Cukai'],'Tax Rate (%)':['Tax Rate (%)','税率（%）','Kadar Cukai (%)'],'Tax Mode':['Tax Mode','税务模式','Mod Cukai'],'Service Charge Enabled':['Service Charge Enabled','启用服务费','Caj Perkhidmatan Diaktifkan'],'Service Charge Name':['Service Charge Name','服务费名称','Nama Caj Perkhidmatan'],'Service Charge Rate (%)':['Service Charge Rate (%)','服务费率（%）','Kadar Caj Perkhidmatan (%)'],
 'Show Logo':['Show Logo','显示标志','Papar Logo'],Address:['Address','地址','Alamat'],Phone:['Phone','电话','Telefon'],'Tax Number':['Tax Number','税号','Nombor Cukai'],'Order Number':['Order Number','订单编号','Nombor Pesanan'],'Table Number':['Table Number','桌号','Nombor Meja'],'Staff Name':['Staff Name','员工姓名','Nama Kakitangan'],'Payment Method':['Payment Method','付款方式','Kaedah Bayaran'],Tax:['Tax','税项','Cukai'],'Service Charge':['Service Charge','服务费','Caj Perkhidmatan'],Discount:['Discount','折扣','Diskaun'],'Item Notes':['Item Notes','商品备注','Nota Item'],'Auto Print':['Auto Print','自动打印','Cetak Automatik'],'Receipt Header':['Receipt Header','收据页首','Pengepala Resit'],'Receipt Footer':['Receipt Footer','收据页尾','Pengaki Resit'],'Thank You Message':['Thank You Message','感谢语','Mesej Terima Kasih'],Copies:['Copies','份数','Salinan'],'Paper Size':['Paper Size','纸张尺寸','Saiz Kertas'],
 'Printer Name':['Printer Name','打印机名称','Nama Pencetak'],Type:['Type','类型','Jenis'],Connection:['Connection','连接方式','Sambungan'],'Paper Width':['Paper Width','纸张宽度','Lebar Kertas'],'IP Address':['IP Address','IP 地址','Alamat IP'],Port:['Port','端口','Port'],'Auto Cut':['Auto Cut','自动切纸','Potong Automatik'],Enabled:['Enabled','已启用','Diaktifkan'],'Station Name':['Station Name','工作站名称','Nama Stesen'],'Station Code':['Station Code','工作站代码','Kod Stesen'],'Station Type':['Station Type','工作站类型','Jenis Stesen'],Printer:['Printer','打印机','Pencetak'],'KDS Device Key':['KDS Device Key','KDS 设备密钥','Kunci Peranti KDS'],Prefix:['Prefix','前缀','Awalan'],Padding:['Padding','补零位数','Pelapik'],'Date Format':['Date Format','日期格式','Format Tarikh'],Reset:['Reset','重置周期','Tetap Semula'],'Backup Mode':['Backup Mode','备份模式','Mod Sandaran'],Provider:['Provider','供应商','Penyedia'],Frequency:['Frequency','频率','Kekerapan'],Retention:['Retention','保留期限','Pengekalan']
};
export function translateSystemLabel(language,label){const values=systemLabels[label];return values?.[language==='zh'?1:language==='ms'?2:0]??label;}

Object.assign(translations.en, { staffProfileManaged: 'Staff details are managed in Admin → Staff. Ask an administrator to update this record.', orderAccessIncomplete: 'Your role needs additional order-taking access. Ask an administrator to review its create, view, edit and submit permissions.' });
Object.assign(translations.zh, { staffProfileManaged: '员工资料由管理后台的员工模块管理，请联系管理员更新。', orderAccessIncomplete: '此角色的点餐权限尚未完整，请联系管理员检查创建、查看、编辑和提交订单的权限。' });
Object.assign(translations.ms, { staffProfileManaged: 'Butiran kakitangan diurus dalam Admin → Staff. Minta pentadbir mengemas kini rekod ini.', orderAccessIncomplete: 'Peranan anda memerlukan akses pesanan tambahan. Minta pentadbir menyemak kebenaran cipta, lihat, edit dan hantar pesanan.' });

export function translateStatus(language, status) {
  const normalized = String(status || '').toUpperCase();
  const labels = {
    en: { DRAFT: 'Draft', CONFIRMED: 'Confirmed', SUBMITTED: 'Submitted', PENDING: 'Pending', PREPARING: 'Preparing', READY: 'Ready', SERVED: 'Served', COMPLETED: 'Completed', CANCELLED: 'Cancelled', UNPAID: 'Unpaid', PARTIALLY_PAID: 'Partially Paid', PAID: 'Paid', AVAILABLE: 'Available', OCCUPIED: 'Occupied', RESERVED: 'Reserved', DIRTY: 'Dirty', CLEANING: 'Cleaning', DISABLED: 'Disabled' },
    zh: { DRAFT: '草稿', CONFIRMED: '已确认', SUBMITTED: '已提交', PENDING: '等待中', PREPARING: '制作中', READY: '已备妥', SERVED: '已上菜', COMPLETED: '已完成', CANCELLED: '已取消', UNPAID: '未付款', PARTIALLY_PAID: '部分付款', PAID: '已付款', AVAILABLE: '可用', OCCUPIED: '使用中', RESERVED: '已预留', DIRTY: '待清洁', CLEANING: '清洁中', DISABLED: '已停用' },
    ms: { DRAFT: 'Draf', CONFIRMED: 'Disahkan', SUBMITTED: 'Dihantar', PENDING: 'Menunggu', PREPARING: 'Sedang Disediakan', READY: 'Sedia', SERVED: 'Dihidang', COMPLETED: 'Selesai', CANCELLED: 'Dibatalkan', UNPAID: 'Belum Dibayar', PARTIALLY_PAID: 'Dibayar Sebahagian', PAID: 'Dibayar', AVAILABLE: 'Tersedia', OCCUPIED: 'Diduduki', RESERVED: 'Ditempah', DIRTY: 'Kotor', CLEANING: 'Pembersihan', DISABLED: 'Dilumpuhkan' },
  };
  return labels[language]?.[normalized] ?? labels.en[normalized] ?? normalized;
}

export function translatePackaging(language, code) {
  const labels = {
    CUP_LID: ['Cup Lid', '杯盖', 'Penutup Cawan'], PAPER_BAG: ['Paper Bag', '纸袋', 'Beg Kertas'], TAKEAWAY_BOX: ['Takeaway Box', '外带盒', 'Kotak Bawa Pulang'],
    CUTLERY: ['Cutlery', '餐具', 'Peralatan Makan'], STRAW: ['Straw', '吸管', 'Penyedut Minuman'], SAUCE: ['Sauce', '酱料', 'Sos'], NAPKIN: ['Napkin', '餐巾纸', 'Tisu'],
  };
  const index = language === 'zh' ? 1 : language === 'ms' ? 2 : 0;
  return labels[code]?.[index] ?? String(code || '').replaceAll('_', ' ');
}

const voucherLabels = {
  cartReviewDiscountHelp: ['Review your items and discounts before continuing.', '继续前请确认商品和优惠。', 'Semak item dan diskaun anda sebelum meneruskan.'],
  cartCurrentBill: ['Current bill', '当前账单', 'Bil semasa'],
  voucherPanelTitle: ['Promotions & vouchers', '促销与优惠券', 'Promosi & baucar'],
  voucherPickerTitle: ['Choose a voucher', '选择优惠券', 'Pilih baucar'],
  voucherOffersEyebrow: ['Offers for this order', '本单优惠', 'Tawaran untuk pesanan ini'],
  voucherAutoPromotion: ['Applied automatically', '已自动应用', 'Digunakan secara automatik'],
  voucherAppliedLabel: ['Applied', '已使用', 'Digunakan'],
  voucherAppliedSuccess: ['Voucher applied. Your order total has been updated.', '优惠券已使用，订单金额已更新。', 'Baucar digunakan. Jumlah pesanan telah dikemas kini.'],
  voucherRemovedSuccess: ['Voucher removed. Your order total has been updated.', '优惠券已移除，订单金额已更新。', 'Baucar dibuang. Jumlah pesanan telah dikemas kini.'],
  voucherRemove: ['Remove', '移除', 'Buang'],
  voucherSelect: ['Select voucher', '选择优惠券', 'Pilih baucar'],
  voucherChange: ['Change voucher', '更换优惠券', 'Tukar baucar'],
  voucherAvailableWord: ['available', '张可用', 'tersedia'],
  voucherAvailableCount: ['{count} available for this order', '本单有 {count} 张可用', '{count} tersedia untuk pesanan ini'],
  voucherLoading: ['Loading vouchers…', '正在加载优惠券…', 'Memuatkan baucar…'],
  voucherBrowseRetry: ['Open to reload available offers', '打开以重新加载优惠', 'Buka untuk muat semula tawaran'],
  voucherCodeLabel: ['Have a voucher code?', '已有优惠码？', 'Ada kod baucar?'],
  voucherCodePlaceholder: ['Enter voucher code', '输入优惠码', 'Masukkan kod baucar'],
  voucherApply: ['Apply', '使用', 'Guna'],
  voucherClose: ['Close voucher picker', '关闭优惠券选择', 'Tutup pilihan baucar'],
  voucherSearch: ['Search voucher name or code', '搜索优惠券名称或优惠码', 'Cari nama atau kod baucar'],
  voucherEligibility: ['Voucher eligibility', '优惠券可用状态', 'Kelayakan baucar'],
  voucherAvailableTab: ['Available', '可用', 'Tersedia'],
  voucherUnavailableTab: ['Not available', '不可用', 'Tidak tersedia'],
  voucherChooseHelp: ['Choose one offer for this order, or enter a code in the order summary.', '为本单选择一张优惠券，或在订单摘要中输入优惠码。', 'Pilih satu tawaran untuk pesanan ini atau masukkan kod dalam ringkasan pesanan.'],
  voucherReplacementHelp: ['Applying another voucher will replace the current voucher.', '使用其他优惠券将替换当前优惠券。', 'Menggunakan baucar lain akan menggantikan baucar semasa.'],
  voucherOnePerOrder: ['One voucher per order. Offer conditions apply.', '每单限用一张优惠券，须符合优惠条件。', 'Satu baucar bagi setiap pesanan. Syarat tawaran terpakai.'],
  voucherOff: ['OFF', '优惠', 'DISKAUN'],
  voucherMinSpend: ['Min. spend {amount}', '最低消费 {amount}', 'Belanja min. {amount}'],
  voucherNoMinimum: ['No minimum spend', '无最低消费', 'Tiada belanja minimum'],
  voucherMaxSaving: ['Up to {amount} off', '最高优惠 {amount}', 'Diskaun sehingga {amount}'],
  voucherValidUntil: ['Valid until {date}', '有效期至 {date}', 'Sah sehingga {date}'],
  voucherDone: ['Done', '完成', 'Selesai'],
  voucherRetry: ['Retry loading vouchers', '重新加载优惠券', 'Cuba muat baucar lagi'],
  voucherSearchEmpty: ['No matching vouchers', '没有匹配的优惠券', 'Tiada baucar sepadan'],
  voucherSearchHelp: ['Try a different name or code.', '请尝试其他名称或优惠码。', 'Cuba nama atau kod lain.'],
  voucherNoAvailable: ['No eligible vouchers for this order', '本单暂无可用优惠券', 'Tiada baucar layak untuk pesanan ini'],
  voucherNoUnavailable: ['No unavailable vouchers', '没有不可用的优惠券', 'Tiada baucar yang tidak tersedia'],
  voucherEmptyHelp: ['Check the other tab for offer availability and conditions.', '可在另一选项卡查看优惠状态和使用条件。', 'Semak tab lain untuk ketersediaan dan syarat tawaran.'],
  voucherLoadFailed: ['Unable to load vouchers. Please retry.', '无法加载优惠券，请重试。', 'Baucar tidak dapat dimuatkan. Sila cuba lagi.'],
  voucherActionUnavailable: ['Voucher changes are unavailable for this order.', '此订单暂时无法更改优惠券。', 'Baucar tidak boleh diubah untuk pesanan ini.'],
  voucherApplyFailed: ['Unable to update the voucher. Please retry.', '无法更新优惠券，请重试。', 'Baucar tidak dapat dikemas kini. Sila cuba lagi.'],
  voucherPaymentLocked: ['Vouchers cannot be changed after a payment is recorded.', '记录付款后无法更改优惠券。', 'Baucar tidak boleh diubah selepas bayaran direkodkan.'],
  voucherStatus_DISABLED: ['This voucher is inactive.', '此优惠券尚未启用。', 'Baucar ini tidak aktif.'],
  voucherStatus_NOT_STARTED: ['This offer has not started yet.', '此优惠尚未开始。', 'Tawaran ini belum bermula.'],
  voucherStatus_EXPIRED: ['This voucher has expired.', '此优惠券已过期。', 'Baucar ini telah tamat tempoh.'],
  voucherStatus_ROLE_NOT_ALLOWED: ['Your staff role is not allowed to use this voucher.', '您的员工角色无权使用此优惠券。', 'Peranan kakitangan anda tidak dibenarkan menggunakan baucar ini.'],
  voucherStatus_APPROVAL_UNAVAILABLE: ['Manager approval is required and is currently unavailable.', '此优惠需要经理批准，目前暂不可用。', 'Kelulusan pengurus diperlukan dan belum tersedia.'],
  voucherStatus_TIME_NOT_ALLOWED: ['This offer is not available at this day or time.', '此优惠不适用于当前日期或时段。', 'Tawaran ini tidak tersedia pada hari atau waktu ini.'],
  voucherStatus_USAGE_LIMIT_REACHED: ['This voucher has reached its usage limit.', '此优惠券已达到使用次数上限。', 'Baucar ini telah mencapai had penggunaan.'],
  voucherStatus_MINIMUM_SPEND_NOT_REACHED: ['The order does not meet the minimum spend.', '订单尚未达到最低消费。', 'Pesanan belum mencapai belanja minimum.'],
  voucherStatus_ORDER_TYPE_NOT_ALLOWED: ['This voucher does not apply to this order type.', '此优惠券不适用于当前订单类型。', 'Baucar ini tidak terpakai untuk jenis pesanan ini.'],
  voucherStatus_STACKING_CONFLICT: ['Cannot be combined with the current promotion or manual discount.', '不能与当前促销或手动折扣同时使用。', 'Tidak boleh digabungkan dengan promosi atau diskaun manual semasa.'],
  voucherStatus_NO_ELIGIBLE_ITEMS: ['No eligible items in this order.', '此订单没有符合条件的商品。', 'Tiada item yang layak dalam pesanan ini.'],
  voucherStatus_ORDER_NOT_EDITABLE: ['This order can no longer be changed.', '此订单已无法更改。', 'Pesanan ini tidak lagi boleh diubah.'],
  receiptBill: ['Bill', '账单', 'Bil'],
  receiptItems: ['Items', '商品', 'Item'],
  receiptVoucher: ['Voucher', '优惠券', 'Baucar'],
  receiptIncluded: ['included', '已含', 'termasuk'],
  receiptRounding: ['Rounding', '舍入调整', 'Pembundaran'],
  receiptPaymentReference: ['Reference', '付款参考号', 'Rujukan'],
};
for (const [key, labels] of Object.entries(voucherLabels)) {
  SUPPORTED_LANGUAGES.forEach((language, index) => { translations[language][key] = labels[index]; });
}

const orderReviewLabels = {
  reviewEstimatedSubtotal: ['Estimated subtotal', '预计小计', 'Anggaran jumlah kecil'],
  reviewCalculatedByServer: ['Calculated by server', '由服务器计算', 'Dikira oleh pelayan'],
  reviewWaitingForSave: ['Waiting for draft save', '等待保存草稿', 'Menunggu draf disimpan'],
  reviewSavedTotal: ['Latest saved draft total', '最近保存的草稿总额', 'Jumlah draf terakhir disimpan'],
  reviewWholeOrderTax: ['Whole-order tax', '整单税费', 'Cukai seluruh pesanan'],
  reviewWholeOrderServiceCharge: ['Whole-order service charge', '整单服务费', 'Caj perkhidmatan seluruh pesanan'],
  reviewWholeOrderSavedTotal: ['Latest saved whole-order total', '最近保存的整单总额', 'Jumlah seluruh pesanan terakhir disimpan'],
  reviewSavedHelp: ['Tax, service charge and total are from the latest saved draft and may change when submitted.', '税费、服务费和总额来自最近保存的草稿，提交时可能变更。', 'Cukai, caj perkhidmatan dan jumlah adalah daripada draf terakhir disimpan dan mungkin berubah semasa penghantaran.'],
  reviewAddOnSavedHelp: ['Whole-order amounts include earlier submitted items and the latest saved add-on items. Amounts may change when submitted.', '整单金额包含之前已提交的商品和最近保存的加单商品，提交时金额可能变更。', 'Amaun seluruh pesanan termasuk item yang telah dihantar dan item tambahan terakhir yang disimpan. Amaun mungkin berubah semasa penghantaran.'],
  orderPriceSummary: ['Price summary', '费用明细', 'Ringkasan harga'],
  orderRounding: ['Rounding', '金额调整', 'Pembundaran'],
  orderQuantity: ['Quantity {count}', '数量 {count}', 'Kuantiti {count}'],
  orderVoidedItem: ['Voided / cancelled', '已作废／取消', 'Dibatalkan'],
  orderSendUnavailable: ['Order submission is unavailable. Please try again.', '暂时无法提交订单，请重试。', 'Pesanan tidak dapat dihantar. Sila cuba lagi.'],
  orderReviewCard: ['Order review', '订单确认', 'Semakan pesanan'],
  orderItemCount: ['{count} items', '{count} 件商品', '{count} item'],
  orderOneItem: ['1 item', '1 件商品', '1 item'],
  orderItemsToSend: ['Items to send', '待发送商品', 'Item untuk dihantar'],
  orderReviewItems: ['Your items', '已选商品', 'Item anda'],
  orderLineTotal: ['Amount', '金额', 'Amaun'],
  orderNoNewItems: ['No new items to send. Return to the menu to add an item.', '没有待发送商品，请返回菜单添加商品。', 'Tiada item baharu untuk dihantar. Kembali ke menu untuk menambah item.'],
  orderBillTotal: ['Bill total', '账单总额', 'Jumlah bil'],
  orderAddOnTotalHelp: ['The bill total includes earlier rounds. Only the new items listed above will be sent.', '账单总额包含之前的轮次，仅发送以上新增商品。', 'Jumlah bil termasuk pusingan terdahulu. Hanya item baharu di atas akan dihantar.'],
  orderDetailsTitle: ['Order details', '订单详情', 'Butiran pesanan'],
  orderRefresh: ['Refresh order details', '刷新订单详情', 'Muat semula butiran pesanan'],
  orderDetailsLoading: ['Loading order details…', '正在加载订单详情…', 'Memuatkan butiran pesanan…'],
  orderPaymentUnavailable: ['Payment is unavailable for this order. Refresh the details before continuing.', '此订单暂时无法付款，请刷新详情后继续。', 'Bayaran tidak tersedia untuk pesanan ini. Muat semula butiran sebelum meneruskan.'],
  orderCancelledReadonly: ['This order is cancelled and cannot be changed.', '此订单已取消，无法修改。', 'Pesanan ini telah dibatalkan dan tidak boleh diubah.'],
};
for (const [key, labels] of Object.entries(orderReviewLabels)) {
  SUPPORTED_LANGUAGES.forEach((language, index) => { translations[language][key] = labels[index]; });
}

const shiftSignOutLabels = {
  activeShiftSignOutTitle: ['Unable to sign out', '暂时无法退出登录', 'Tidak dapat log keluar'],
  activeShiftSignOutMessage: ['This terminal has an open shift. Close the shift before signing out, or use Switch Staff to hand over.', '此终端仍有未结束的班次。请先关闭班次再退出登录；如需交接，请使用“切换员工”。', 'Terminal ini mempunyai syif yang masih dibuka. Tutup syif sebelum log keluar, atau gunakan Tukar Kakitangan untuk menyerahkan tugas.'],
  activeShiftUnlockHelp: ['Unlock the terminal to close the shift.', '请先解锁终端，再关闭班次。', 'Buka kunci terminal untuk menutup syif.'],
  activeShiftReturnLock: ['Return to lock screen', '返回锁定画面', 'Kembali ke skrin kunci'],
  activeShiftReturnPos: ['Return to POS', '返回收银台', 'Kembali ke POS'],
  activeShiftGoToShift: ['Go to Shift', '前往班次', 'Pergi ke Syif'],
};
for (const [key, labels] of Object.entries(shiftSignOutLabels)) {
  SUPPORTED_LANGUAGES.forEach((language, index) => { translations[language][key] = labels[index]; });
}

const sessionHeaderLabels = {
  shellWorkspace: ['POS workspace', '收银工作区', 'Ruang kerja POS'],
  shellRestaurantPos: ['Restaurant POS', '餐厅收银系统', 'POS Restoran'],
  shellCurrentShift: ['Current Shift', '当前班次', 'Syif Semasa'],
  shellShiftOpen: ['Open', '进行中', 'Dibuka'],
  shellShiftClosed: ['Closed', '已结束', 'Ditutup'],
  shellNoOpenShift: ['No open shift', '未开班', 'Tiada syif terbuka'],
  shellStaffActive: ['Staff session active', '员工已登录', 'Sesi kakitangan aktif'],
  shellLanguage: ['Language', '语言', 'Bahasa'],
  shellStaffMenu: ['Staff account: {name}', '员工账户：{name}', 'Akaun kakitangan: {name}'],
  shellStaffActions: ['Staff actions', '员工操作', 'Tindakan kakitangan'],
  shellStaffAccount: ['Staff account', '员工账户', 'Akaun kakitangan'],
  shellProfileHelp: ['View your profile', '查看个人资料', 'Lihat profil anda'],
  shellSwitchStaff: ['Switch Staff', '切换员工', 'Tukar Kakitangan'],
  shellSwitchHelp: ['Sign in with another staff PIN', '使用另一位员工的 PIN 登录', 'Log masuk dengan PIN kakitangan lain'],
};
for (const [key, labels] of Object.entries(sessionHeaderLabels)) {
  SUPPORTED_LANGUAGES.forEach((language, index) => { translations[language][key] = labels[index]; });
}

const paymentRefreshLabels = {
  staleDraftCloseReview: ['Close this dialog to review the latest cart, then reopen the item.', '请关闭窗口，检查最新购物车后重新打开商品。', 'Tutup dialog ini untuk menyemak troli terkini, kemudian buka semula item.'],
  paymentRecordedRefreshFailed: ['Payment recorded, but the balance could not be refreshed. Retry loading the balance before taking another payment.', '付款已记录，但无法刷新余额。请先重试加载余额，再收取下一笔付款。', 'Bayaran telah direkodkan, tetapi baki tidak dapat dimuat semula. Cuba muat semula baki sebelum menerima bayaran lain.'],
  paymentBalanceRefreshFailed: ['Unable to refresh the payment balance. Please try again.', '无法刷新付款余额，请重试。', 'Baki bayaran tidak dapat dimuat semula. Sila cuba lagi.'],
};
for (const [key, labels] of Object.entries(paymentRefreshLabels)) {
  SUPPORTED_LANGUAGES.forEach((language, index) => { translations[language][key] = labels[index]; });
}
