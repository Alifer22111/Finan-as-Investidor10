import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDoc,
  getDocFromServer,
} from 'firebase/firestore';
import Chart from 'chart.js/auto';
import firebaseConfig from './firebase-applet-config.json';

// =============================================================================
// 1. FIREBASE INITIALIZATION & FIRESTORE ERROR HANDLING
// =============================================================================
const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore client is offline or checking connection.');
    }
  }
}
testFirestoreConnection();

// =============================================================================
// 2. DEFAULT DATA & APPLICATION STATE
// =============================================================================
const DEFAULT_INCOME = 6500;

const DEFAULT_LIMITS = [
  { category: 'essenciais', limit: 3500 },
  { category: 'lazer', limit: 1000 },
  { category: 'investimentos', limit: 1500 },
];

const DEFAULT_CATEGORIES = [
  { id: 'cat-moradia', name: 'Moradia & Aluguel', pillar: 'essenciais', color: '#10b981', monthlyLimit: 2000 },
  { id: 'cat-alimentacao', name: 'Alimentação & Supermercado', pillar: 'essenciais', color: '#059669', monthlyLimit: 1200 },
  { id: 'cat-contas', name: 'Contas Básicas (Água/Luz/Net)', pillar: 'essenciais', color: '#14b8a6', monthlyLimit: 400 },
  { id: 'cat-transporte', name: 'Transporte & Combustível', pillar: 'essenciais', color: '#0d9488', monthlyLimit: 500 },
  { id: 'cat-saude', name: 'Saúde & Farmácia', pillar: 'essenciais', color: '#0f766e', monthlyLimit: 300 },
  { id: 'cat-restaurantes', name: 'Restaurantes & Bares', pillar: 'lazer', color: '#f59e0b', monthlyLimit: 400 },
  { id: 'cat-delivery', name: 'Delivery & Lanches', pillar: 'lazer', color: '#d97706', monthlyLimit: 250 },
  { id: 'cat-streaming', name: 'Streaming & Assinaturas', pillar: 'lazer', color: '#b45309', monthlyLimit: 120 },
  { id: 'cat-viagens', name: 'Viagens & Lazer', pillar: 'lazer', color: '#ea580c', monthlyLimit: 500 },
  { id: 'cat-acoes', name: 'Ações B3 (Investidor 10)', pillar: 'investimentos', color: '#0ea5e9', monthlyLimit: 800 },
  { id: 'cat-fiis', name: 'Fundos Imobiliários FIIs', pillar: 'investimentos', color: '#0284c7', monthlyLimit: 600 },
  { id: 'cat-crypto', name: 'Criptomoedas', pillar: 'investimentos', color: '#0369a1', monthlyLimit: 200 },
];

const DEFAULT_TRANSACTIONS = [
  { id: 'tx-1', description: 'Supermercado Mensal', value: 850.0, date: '2026-06-01', category: 'essenciais', categoryId: 'cat-alimentacao', tag: 'Alimentação & Supermercado' },
  { id: 'tx-2', description: 'Aluguel do Imóvel', value: 1800.0, date: '2026-06-01', category: 'essenciais', categoryId: 'cat-moradia', tag: 'Moradia & Aluguel' },
  { id: 'tx-3', description: 'Conta de Energia Elétrica', value: 195.3, date: '2026-06-02', category: 'essenciais', categoryId: 'cat-contas', tag: 'Contas Básicas' },
  { id: 'tx-4', description: 'Assinatura Netflix & Spotify', value: 75.8, date: '2026-06-02', category: 'lazer', categoryId: 'cat-streaming', tag: 'Streaming & Assinaturas' },
  { id: 'tx-5', description: 'Jantar com Amigos', value: 160.0, date: '2026-06-02', category: 'lazer', categoryId: 'cat-restaurantes', tag: 'Restaurantes & Bares' },
  { id: 'tx-6', description: 'Aporte Mensal PETR4', value: 600.0, date: '2026-06-03', category: 'investimentos', categoryId: 'cat-acoes', tag: 'Ações B3' },
  { id: 'tx-7', description: 'Compra de Cotas MXRF11', value: 400.0, date: '2026-06-03', category: 'investimentos', categoryId: 'cat-fiis', tag: 'Fundos Imobiliários FIIs' },
];

const DEFAULT_ASSETS = [
  {
    id: 'asset-1',
    symbol: 'PETR4',
    name: 'Petrobras PN',
    type: 'acao',
    quantity: 80,
    buyPrice: 35.2,
    currentPrice: 38.45,
    changePercent: 1.3,
    dividendYield: 15.2,
    pvp: 1.12,
    pl: 4.18,
    investidor10Url: 'https://investidor10.com.br/acoes/petr4/',
  },
  {
    id: 'asset-2',
    symbol: 'MXRF11',
    name: 'Maxi Renda FII',
    type: 'fii',
    quantity: 150,
    buyPrice: 10.15,
    currentPrice: 10.12,
    changePercent: -0.29,
    dividendYield: 12.8,
    pvp: 1.01,
    investidor10Url: 'https://investidor10.com.br/fiis/mxrf11/',
  },
  {
    id: 'asset-3',
    symbol: 'BTC',
    name: 'Bitcoin',
    type: 'crypto',
    quantity: 0.008,
    buyPrice: 310000.0,
    currentPrice: 358400.0,
    changePercent: 2.45,
    dividendYield: 0,
    investidor10Url: 'https://investidor10.com.br/criptomoedas/bitcoin/',
  },
];

const COLOR_PALETTE = [
  '#10b981',
  '#059669',
  '#14b8a6',
  '#0ea5e9',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#ea580c',
  '#ef4444',
  '#64748b',
];

const POPULAR_TICKERS = [
  { symbol: 'PETR4', name: 'Petrobras PN', type: 'acao' },
  { symbol: 'VALE3', name: 'Vale ON', type: 'acao' },
  { symbol: 'ITUB4', name: 'Itaú Unibanco', type: 'acao' },
  { symbol: 'BBAS3', name: 'Banco do Brasil', type: 'acao' },
  { symbol: 'WEGE3', name: 'Weg ON', type: 'acao' },
  { symbol: 'MXRF11', name: 'Maxi Renda FII', type: 'fii' },
  { symbol: 'HGLG11', name: 'CSHG Logística', type: 'fii' },
  { symbol: 'XPML11', name: 'XP Malls FII', type: 'fii' },
  { symbol: 'BTC', name: 'Bitcoin', type: 'crypto' },
];

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const state = {
  activeTab: 'dashboard',
  user: /** @type {import('firebase/auth').User | null} */ (null),
  unsubFirestore: /** @type {(() => void) | null} */ (null),

  income: Number(localStorage.getItem('finance_income') || DEFAULT_INCOME),
  limits: readStorage('finance_limits', DEFAULT_LIMITS),
  categories: readStorage('finance_categories', DEFAULT_CATEGORIES),
  transactions: readStorage('finance_transactions', DEFAULT_TRANSACTIONS),
  assets: readStorage('finance_assets', DEFAULT_ASSETS),

  // Dashboard interactive states
  calcFilter: 'all',
  simCutLazerPct: 20,
  simAnnualRate: 11.5,
  customMonthlyAporte: /** @type {number | null} */ (null),

  // Expenses & Category states
  txPillar: 'essenciais',
  catPillar: 'essenciais',
  catColor: COLOR_PALETTE[0],
  catListFilter: 'todos',
  filterSearch: '',
  filterPillar: 'todos',
  filterCategory: 'todos',
  sortKey: 'date',
  sortOrder: 'desc',

  // Goals inline edit
  editingPillar: /** @type {string | null} */ (null),
  editingSubCatId: /** @type {string | null} */ (null),

  // Investments sync
  isSyncingQuotes: false,
  quoteError: '',
  lastQuoteSync: localStorage.getItem('finance_last_assets_sync') || '',

  // Calculators
  calcMode: 'compound',
  antType: 'comercial',
};

// Chart.js instances
let doughnutChart = /** @type {Chart | null} */ (null);
let budgetBarsChart = /** @type {Chart | null} */ (null);
let calculatorChart = /** @type {Chart | null} */ (null);

// =============================================================================
// 3. HELPERS & FORMATTING
// =============================================================================
function formatCurrency(val) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function persistLocal() {
  localStorage.setItem('finance_income', String(state.income));
  localStorage.setItem('finance_limits', JSON.stringify(state.limits));
  localStorage.setItem('finance_categories', JSON.stringify(state.categories));
  localStorage.setItem('finance_transactions', JSON.stringify(state.transactions));
  localStorage.setItem('finance_assets', JSON.stringify(state.assets));
}

function getPillarLabel(pillar) {
  if (pillar === 'essenciais') return 'Gastos Essenciais';
  if (pillar === 'lazer') return 'Lazer';
  return 'Investimentos';
}

function getInvestidor10Url(asset) {
  if (asset.investidor10Url) return asset.investidor10Url;
  const sym = (asset.symbol || '').toUpperCase().trim();
  if (asset.type === 'acao') return `https://investidor10.com.br/acoes/${sym.toLowerCase()}/`;
  if (asset.type === 'fii') return `https://investidor10.com.br/fiis/${sym.toLowerCase()}/`;
  if (asset.type === 'crypto') {
    const map = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana' };
    return `https://investidor10.com.br/criptomoedas/${map[sym] || 'bitcoin'}/`;
  }
  return 'https://investidor10.com.br/';
}

// =============================================================================
// 4. FIRESTORE DATABASE OPERATIONS
// =============================================================================
async function saveIncomeToDb(userId, income) {
  const path = `users/${userId}`;
  try {
    await setDoc(doc(db, 'users', userId), { income, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function saveTransactionToDb(userId, tx) {
  const path = `users/${userId}/transactions/${tx.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'transactions', tx.id), {
      ...tx,
      userId,
      createdAt: tx.date || new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteTransactionFromDb(userId, txId) {
  const path = `users/${userId}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function saveCategoryToDb(userId, cat) {
  const path = `users/${userId}/categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'categories', cat.id), { ...cat, userId });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteCategoryFromDb(userId, catId) {
  const path = `users/${userId}/categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function saveAssetToDb(userId, asset) {
  const path = `users/${userId}/assets/${asset.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'assets', asset.id), {
      ...asset,
      userId,
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteAssetFromDb(userId, assetId) {
  const path = `users/${userId}/assets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'assets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function saveBudgetLimitToDb(userId, lim) {
  const path = `users/${userId}/budgetLimits/${lim.category}`;
  try {
    await setDoc(doc(db, 'users', userId, 'budgetLimits', lim.category), {
      id: lim.category,
      category: lim.category,
      limit: lim.limit,
      userId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function seedInitialUserData(userId) {
  try {
    const userDoc = await getDoc(doc(db, 'users', userId));
    if (!userDoc.exists()) {
      await saveIncomeToDb(userId, state.income);
      for (const lim of state.limits) await saveBudgetLimitToDb(userId, lim);
      for (const cat of state.categories) await saveCategoryToDb(userId, cat);
      for (const tx of state.transactions) await saveTransactionToDb(userId, tx);
      for (const asset of state.assets) await saveAssetToDb(userId, asset);
    }
  } catch (error) {
    console.warn('Não foi possível inicializar dados no Firestore:', error);
  }
}

function subscribeToFirestore(userId) {
  const unsubs = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'users', userId),
      (snap) => {
        if (snap.exists() && snap.data()?.income !== undefined) {
          state.income = Number(snap.data().income);
          persistLocal();
          renderAll();
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', userId, 'transactions'),
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push(d.data()));
        if (list.length > 0 || !snap.empty) {
          state.transactions = list;
          persistLocal();
          renderAll();
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/transactions`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', userId, 'categories'),
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push(d.data()));
        if (list.length > 0 || !snap.empty) {
          state.categories = list;
          persistLocal();
          renderAll();
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/categories`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', userId, 'assets'),
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push(d.data()));
        if (list.length > 0 || !snap.empty) {
          state.assets = list;
          persistLocal();
          renderAll();
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/assets`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', userId, 'budgetLimits'),
      (snap) => {
        const list = [];
        snap.forEach((d) => list.push(d.data()));
        if (list.length > 0) {
          state.limits = list;
          persistLocal();
          renderAll();
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/budgetLimits`)
    )
  );

  return () => unsubs.forEach((fn) => fn());
}

// =============================================================================
// 5. COMPUTED METRICS
// =============================================================================
function computeTotals() {
  let essenciais = 0;
  let lazer = 0;
  let investimentos = 0;

  for (const tx of state.transactions) {
    if (tx.category === 'essenciais') essenciais += Number(tx.value) || 0;
    else if (tx.category === 'lazer') lazer += Number(tx.value) || 0;
    else if (tx.category === 'investimentos') investimentos += Number(tx.value) || 0;
  }

  const totalDespesas = essenciais + lazer;
  const totalSpent = essenciais + lazer + investimentos;
  const remainingBalance = state.income - totalSpent;
  const savingsRate = state.income > 0 ? ((state.income - totalDespesas) / state.income) * 100 : 0;

  return { essenciais, lazer, investimentos, totalDespesas, totalSpent, remainingBalance, savingsRate };
}

function computePortfolio() {
  let totalCost = 0;
  let totalCurrent = 0;
  let totalAnnualDividends = 0;

  for (const a of state.assets) {
    const qty = Number(a.quantity) || 0;
    const buy = Number(a.buyPrice) || 0;
    const cur = Number(a.currentPrice || a.buyPrice) || 0;
    const dy = Number(a.dividendYield) || 0;
    const val = qty * cur;

    totalCost += qty * buy;
    totalCurrent += val;
    if (dy > 0) totalAnnualDividends += val * (dy / 100);
  }

  const totalProfit = totalCurrent - totalCost;
  const yieldPercent = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;
  const avgDy = totalCurrent > 0 ? (totalAnnualDividends / totalCurrent) * 100 : 0;
  const monthlyPassive = totalAnnualDividends / 12;

  return { totalCost, totalCurrent, totalProfit, yieldPercent, totalAnnualDividends, avgDy, monthlyPassive };
}

function computeExceededPillars(totals) {
  return state.limits.filter((l) => {
    const spent = totals[l.category] || 0;
    return l.limit > 0 && spent > l.limit;
  });
}

// =============================================================================
// 6. INVESTIDOR 10 LIVE QUOTES SYNC
// =============================================================================
async function syncInvestidor10Quotes() {
  if (state.assets.length === 0 || state.isSyncingQuotes) return;

  state.isSyncingQuotes = true;
  state.quoteError = '';
  renderInvestmentsTab();

  try {
    const symbols = state.assets.map((a) => a.symbol.trim().toUpperCase()).join(',');
    const resp = await fetch(`/api/quotes?symbols=${encodeURIComponent(symbols)}`);
    if (!resp.ok) throw new Error('Falha ao consultar API de cotações.');

    const payload = await resp.json();
    if (!payload.success || !payload.data) throw new Error('Resposta de cotações inválida.');

    const map = payload.data;
    state.assets = state.assets.map((asset) => {
      const live = map[asset.symbol.toUpperCase()];
      if (!live) return asset;
      const updated = {
        ...asset,
        currentPrice: live.price,
        changePercent: live.changePercent,
        dividendYield: live.dividendYield !== undefined ? live.dividendYield : asset.dividendYield,
        pvp: live.pvp !== undefined ? live.pvp : asset.pvp,
        pl: live.pl !== undefined ? live.pl : asset.pl,
        investidor10Url: live.investidor10Url || asset.investidor10Url,
        lastUpdated: new Date().toISOString(),
      };
      if (state.user) saveAssetToDb(state.user.uid, updated);
      return updated;
    });

    const nowIso = new Date().toISOString();
    state.lastQuoteSync = nowIso;
    localStorage.setItem('finance_last_assets_sync', nowIso);
    persistLocal();
  } catch (err) {
    console.error(err);
    state.quoteError = 'Não foi possível sincronizar agora; exibindo última cotação salva.';
  } finally {
    state.isSyncingQuotes = false;
    renderAll();
  }
}

// =============================================================================
// 7. RENDER FUNCTIONS
// =============================================================================
function renderAuthHeader() {
  const container = document.getElementById('auth-controls');
  const syncLabel = document.getElementById('sync-indicator-label');
  if (!container) return;

  if (state.user) {
    const name = escapeHtml(state.user.displayName || state.user.email || 'Conta Google');
    const avatarHtml = state.user.photoURL
      ? `<img src="${escapeHtml(state.user.photoURL)}" alt="${name}" class="user-avatar" referrerpolicy="no-referrer" />`
      : '';
    container.innerHTML = `
      <div class="user-account-bar">
        ${avatarHtml}
        <span class="user-name">${name}</span>
        <button type="button" class="btn-secondary btn-sm" id="btn-google-logout">Sair</button>
      </div>
    `;
    document.getElementById('btn-google-logout')?.addEventListener('click', async () => {
      await signOut(auth);
    });
    if (syncLabel) syncLabel.textContent = 'Firestore sincronizado em tempo real';
  } else {
    container.innerHTML = `<button type="button" class="btn-primary btn-sm" id="btn-google-login">Salvar na Nuvem</button>`;
    document.getElementById('btn-google-login')?.addEventListener('click', async () => {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        console.error('Erro no login Google:', err);
      }
    });
    if (syncLabel) syncLabel.textContent = 'Armazenamento local ativo';
  }
}

function renderGlobalAlert(totals) {
  const banner = document.getElementById('global-alert-banner');
  const msg = document.getElementById('global-alert-message');
  if (!banner || !msg) return;

  const exceeded = computeExceededPillars(totals);
  if (exceeded.length === 0) {
    banner.classList.add('is-hidden');
  } else {
    banner.classList.remove('is-hidden');
    msg.textContent = `Você ultrapassou o orçamento planejado em: ${exceeded
      .map((l) => getPillarLabel(l.category))
      .join(', ')}.`;
  }
}

function renderDashboard() {
  const totals = computeTotals();
  const portfolio = computePortfolio();
  renderGlobalAlert(totals);

  // KPIs
  const elIncome = document.getElementById('kpi-income-value');
  const elExp = document.getElementById('kpi-expenses-value');
  const elExpBreak = document.getElementById('kpi-expenses-breakdown');
  const elExpPct = document.getElementById('kpi-expenses-percent');
  const elBal = document.getElementById('kpi-balance-value');
  const elSav = document.getElementById('kpi-savings-rate');
  const elPort = document.getElementById('kpi-portfolio-value');
  const elYield = document.getElementById('kpi-portfolio-yield');

  if (elIncome) elIncome.textContent = formatCurrency(state.income);
  if (elExp) elExp.textContent = formatCurrency(totals.totalDespesas);
  if (elExpBreak) {
    elExpBreak.textContent = `Essenciais ${formatCurrency(totals.essenciais)} + Lazer ${formatCurrency(totals.lazer)}`;
  }
  if (elExpPct) {
    const pct = state.income > 0 ? ((totals.totalDespesas / state.income) * 100).toFixed(0) : '0';
    elExpPct.textContent = `${pct}% da renda`;
  }
  if (elBal) {
    elBal.textContent = formatCurrency(totals.remainingBalance);
    elBal.classList.toggle('text-danger', totals.remainingBalance < 0);
  }
  if (elSav) {
    elSav.textContent =
      totals.remainingBalance >= 0 ? `+${totals.savingsRate.toFixed(1)}% livre` : 'Déficit mensal';
    elSav.className = `tabular ${totals.remainingBalance >= 0 ? 'text-positive' : 'text-danger'}`;
  }
  if (elPort) elPort.textContent = formatCurrency(portfolio.totalCurrent);
  if (elYield) {
    const sign = portfolio.yieldPercent >= 0 ? '+' : '';
    elYield.textContent = `${sign}${portfolio.yieldPercent.toFixed(1)}%`;
    elYield.className = `tabular ${portfolio.yieldPercent >= 0 ? 'text-positive' : 'text-danger'}`;
  }

  // Unified Calculations Grid Visibility
  const unifiedGrid = document.getElementById('unified-calc-grid');
  const colExp = document.getElementById('calc-col-expenses');
  const colInv = document.getElementById('calc-col-investments');
  if (unifiedGrid && colExp && colInv) {
    colExp.classList.toggle('is-hidden', state.calcFilter === 'investimentos');
    colInv.classList.toggle('is-hidden', state.calcFilter === 'despesas');
    unifiedGrid.classList.toggle('is-single-col', state.calcFilter !== 'all');
  }

  // Burn Rate & Month-End Projection
  const now = new Date();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
  const dailyBurn = totals.totalDespesas / dayOfMonth;
  const projectedMonthEnd = dailyBurn * daysInMonth;
  const projectedRemaining = state.income - (projectedMonthEnd + totals.investimentos);

  const elCycleMeta = document.getElementById('burn-cycle-meta');
  const elDailyBurn = document.getElementById('calc-daily-burn');
  const elProjEnd = document.getElementById('calc-month-projection');
  const elPctNow = document.getElementById('calc-burn-pct-now');
  const elPctProj = document.getElementById('calc-burn-pct-proj');
  const elBurnBar = document.getElementById('calc-burn-bar');
  const elDaysLeft = document.getElementById('calc-days-left');
  const elProjRem = document.getElementById('calc-projected-remaining');

  if (elCycleMeta) elCycleMeta.textContent = `Dia ${dayOfMonth} de ${daysInMonth} · Ciclo mensal`;
  if (elDailyBurn) elDailyBurn.textContent = `${formatCurrency(dailyBurn)} /dia`;
  if (elProjEnd) {
    elProjEnd.textContent = formatCurrency(projectedMonthEnd);
    elProjEnd.classList.toggle('text-danger', projectedMonthEnd > state.income);
  }
  const pctNow = state.income > 0 ? Math.min(100, (totals.totalDespesas / state.income) * 100) : 0;
  const pctProj = state.income > 0 ? (projectedMonthEnd / state.income) * 100 : 0;
  if (elPctNow) elPctNow.textContent = `Comprometido: ${pctNow.toFixed(0)}%`;
  if (elPctProj) elPctProj.textContent = `Projetado: ${pctProj.toFixed(0)}% da renda`;
  if (elBurnBar) {
    elBurnBar.style.width = `${pctNow}%`;
    elBurnBar.classList.toggle('is-danger', projectedMonthEnd > state.income);
  }
  if (elDaysLeft) elDaysLeft.textContent = `Restam ${daysRemaining} dias`;
  if (elProjRem) {
    elProjRem.textContent = `Previsão de ${projectedRemaining >= 0 ? 'sobra' : 'déficit'}: ${formatCurrency(
      Math.abs(projectedRemaining)
    )}`;
    elProjRem.className = `tabular ${projectedRemaining >= 0 ? 'text-positive' : 'text-danger'}`;
  }

  // 50 / 30 / 20 Rule
  const pctEss = state.income > 0 ? (totals.essenciais / state.income) * 100 : 0;
  const pctLaz = state.income > 0 ? (totals.lazer / state.income) * 100 : 0;
  const pctInv = state.income > 0 ? (totals.investimentos / state.income) * 100 : 0;
  document.getElementById('rule-pct-essenciais').textContent = `${pctEss.toFixed(0)}%`;
  document.getElementById('rule-target-essenciais').textContent = `Alvo: ${formatCurrency(state.income * 0.5)}`;
  document.getElementById('rule-pct-lazer').textContent = `${pctLaz.toFixed(0)}%`;
  document.getElementById('rule-target-lazer').textContent = `Alvo: ${formatCurrency(state.income * 0.3)}`;
  document.getElementById('rule-pct-investimentos').textContent = `${pctInv.toFixed(0)}%`;
  document.getElementById('rule-target-investimentos').textContent = `Alvo: ${formatCurrency(state.income * 0.2)}`;

  // Lazer Cut Simulator
  const cutMonthly = totals.lazer * (state.simCutLazerPct / 100);
  const simMonthlyRate = Math.pow(1 + state.simAnnualRate / 100, 1 / 12) - 1;
  let acc5y = 0;
  for (let i = 0; i < 60; i++) {
    acc5y = acc5y * (1 + simMonthlyRate) + cutMonthly;
  }
  document.getElementById('sim-cut-lazer-label').textContent = `${state.simCutLazerPct}% de corte`;
  document.getElementById('sim-cut-monthly').textContent = `+${formatCurrency(cutMonthly)}/mês`;
  document.getElementById('sim-cut-5y-label').textContent = `Acumulado em 5 anos a ${state.simAnnualRate}% a.a.`;
  document.getElementById('sim-cut-5y').textContent = formatCurrency(acc5y);

  // Unified Investments Calculations (First Million + Passive Income)
  const effectiveAporte =
    state.customMonthlyAporte !== null
      ? state.customMonthlyAporte
      : totals.investimentos > 0
      ? totals.investimentos
      : 1000;

  const aporteSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('dash-sim-aporte'));
  if (aporteSlider && state.customMonthlyAporte === null) {
    aporteSlider.value = String(Math.min(10000, Math.max(200, Math.round(effectiveAporte / 100) * 100)));
  }

  let balance = portfolio.totalCurrent;
  let contributed = portfolio.totalCurrent;
  let months = 0;
  while (balance < 1000000 && months < 720) {
    months++;
    balance = balance * (1 + simMonthlyRate) + effectiveAporte;
    contributed += effectiveAporte;
  }
  const milProgress = Math.min(100, (portfolio.totalCurrent / 1000000) * 100);
  const milInterest = Math.max(0, balance - contributed);

  document.getElementById('dash-million-years').textContent = `${(months / 12).toFixed(1)} anos`;
  document.getElementById('dash-million-months').textContent = `${months} meses com aporte de ${formatCurrency(
    effectiveAporte
  )}/mês`;
  document.getElementById('dash-million-pct').textContent = `${milProgress.toFixed(1)}%`;
  document.getElementById('dash-million-current').textContent = `${formatCurrency(portfolio.totalCurrent)} de R$ 1M`;
  document.getElementById('dash-million-bar').style.width = `${Math.max(1, milProgress)}%`;
  document.getElementById('dash-million-contributed').textContent = formatCurrency(contributed);
  document.getElementById('dash-million-interest').textContent = `+${formatCurrency(milInterest)}`;

  // Passive Income & Coverage
  const coveragePct = totals.essenciais > 0 ? Math.min(100, (portfolio.monthlyPassive / totals.essenciais) * 100) : 100;
  document.getElementById('dash-passive-monthly').textContent = `${formatCurrency(portfolio.monthlyPassive)} /mês`;
  document.getElementById('dash-passive-annual').textContent = `${formatCurrency(portfolio.totalAnnualDividends)}/ano previstos`;
  document.getElementById('dash-avg-dy').textContent = `${portfolio.avgDy.toFixed(1)}% a.a.`;
  document.getElementById('dash-essenciais-coverage').textContent = `${coveragePct.toFixed(1)}% dos essenciais`;
  document.getElementById('dash-coverage-bar').style.width = `${coveragePct}%`;

  document.getElementById('dash-sim-aporte-val').textContent = formatCurrency(effectiveAporte);
  document.getElementById('dash-sim-rate-val').textContent = `${state.simAnnualRate}% a.a.`;
  document.getElementById('dash-sim-initial-label').textContent = `Patrimônio inicial: ${formatCurrency(portfolio.totalCurrent)}`;

  // Doughnut legend
  document.getElementById('legend-essenciais').textContent = formatCurrency(totals.essenciais);
  document.getElementById('legend-lazer').textContent = formatCurrency(totals.lazer);
  document.getElementById('legend-investimentos').textContent = formatCurrency(totals.investimentos);

  renderDashboardCharts(totals);
  renderDashboardLists();
}

function renderDashboardCharts(totals) {
  // 1. Doughnut Chart
  const pieValues = [totals.essenciais, totals.lazer, totals.investimentos];
  const hasPieData = pieValues.some((v) => v > 0);
  const doughnutCanvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('chart-doughnut'));
  const doughnutEmpty = document.getElementById('doughnut-empty');

  if (doughnutCanvas && doughnutEmpty) {
    doughnutCanvas.classList.toggle('is-hidden', !hasPieData);
    doughnutEmpty.classList.toggle('is-hidden', hasPieData);

    if (hasPieData) {
      if (doughnutChart) {
        doughnutChart.data.datasets[0].data = pieValues;
        doughnutChart.update();
      } else {
        doughnutChart = new Chart(doughnutCanvas, {
          type: 'doughnut',
          data: {
            labels: ['Gastos Essenciais', 'Lazer', 'Investimentos'],
            datasets: [
              {
                data: pieValues,
                backgroundColor: ['#10b981', '#f59e0b', '#0ea5e9'],
                borderWidth: 2,
                borderColor: '#ffffff',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (ctx) => `${ctx.label}: ${formatCurrency(Number(ctx.raw))}`,
                },
              },
            },
          },
        });
      }
    }
  }

  // 2. Budget Comparison Bar Chart
  const barCanvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('chart-budget-bars'));
  if (barCanvas) {
    const labels = ['Essenciais', 'Lazer', 'Investimentos'];
    const limitVals = ['essenciais', 'lazer', 'investimentos'].map((cat) => {
      const found = state.limits.find((l) => l.category === cat);
      return found ? found.limit : 0;
    });
    const realVals = [totals.essenciais, totals.lazer, totals.investimentos];
    const realColors = realVals.map((val, idx) =>
      limitVals[idx] > 0 && val > limitVals[idx] ? '#dc2626' : '#10b981'
    );

    if (budgetBarsChart) {
      budgetBarsChart.data.datasets[0].data = limitVals;
      budgetBarsChart.data.datasets[1].data = realVals;
      budgetBarsChart.data.datasets[1].backgroundColor = realColors;
      budgetBarsChart.update();
    } else {
      budgetBarsChart = new Chart(barCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Limite Planejado',
              data: limitVals,
              backgroundColor: '#e2e8f0',
              borderRadius: 6,
            },
            {
              label: 'Valor Realizado',
              data: realVals,
              backgroundColor: realColors,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                callback: (v) => `R$ ${v}`,
              },
              grid: { color: '#f1f5f9' },
            },
            x: {
              grid: { display: false },
            },
          },
          plugins: {
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw))}`,
              },
            },
          },
        },
      });
    }
  }
}

function renderDashboardLists() {
  const assetsWrap = document.getElementById('dashboard-top-assets');
  const txWrap = document.getElementById('dashboard-recent-txs');

  if (assetsWrap) {
    if (state.assets.length === 0) {
      assetsWrap.innerHTML = `<div class="empty-inline">Nenhum ativo cadastrado. Adicione ativos na aba Investidor 10.</div>`;
    } else {
      assetsWrap.innerHTML = state.assets
        .slice(0, 3)
        .map((a) => {
          const cur = a.currentPrice || a.buyPrice;
          const subText =
            a.dividendYield && a.dividendYield > 0 ? `DY ${a.dividendYield}%` : `${a.quantity} cotas`;
          return `
            <div class="list-item-row">
              <div>
                <span class="list-item-title tabular">${escapeHtml(a.symbol)} · ${escapeHtml(a.type.toUpperCase())}</span>
                <span class="list-item-meta">${escapeHtml(a.name)}</span>
              </div>
              <div class="text-right">
                <strong class="tabular">${formatCurrency(cur)}</strong>
                <span class="meta-text tabular">${escapeHtml(subText)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  if (txWrap) {
    if (state.transactions.length === 0) {
      txWrap.innerHTML = `<div class="empty-inline">Nenhum lançamento registrado neste mês.</div>`;
    } else {
      txWrap.innerHTML = state.transactions
        .slice(-3)
        .reverse()
        .map((tx) => {
          const prefix = tx.category === 'investimentos' ? '+' : '-';
          const cls = tx.category === 'investimentos' ? 'text-sky' : '';
          return `
            <div class="list-item-row">
              <div>
                <span class="list-item-title">${escapeHtml(tx.description)}</span>
                <span class="list-item-meta">
                  <span class="tabular">${escapeHtml(tx.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${escapeHtml(tx.tag)}</span>
                </span>
              </div>
              <strong class="tabular ${cls}">${prefix}${formatCurrency(tx.value)}</strong>
            </div>
          `;
        })
        .join('');
    }
  }
}

// =============================================================================
// 8. EXPENSES & CUSTOM CATEGORIES TAB
// =============================================================================
function renderExpensesTab() {
  // Swatches for category creator
  const swatchContainer = document.getElementById('cat-color-swatches');
  if (swatchContainer) {
    swatchContainer.innerHTML = COLOR_PALETTE.map(
      (c) => `
        <button
          type="button"
          class="swatch-btn ${state.catColor === c ? 'is-selected' : ''}"
          style="background-color: ${c};"
          data-pick-color="${c}"
          aria-label="Selecionar cor ${c}"
        ></button>
      `
    ).join('');
  }

  // Category Select in Transaction Form (filtered by selected pillar)
  const txCatSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('tx-category-select'));
  if (txCatSelect) {
    const matching = state.categories.filter((c) => c.pillar === state.txPillar);
    const prevVal = txCatSelect.value;
    if (matching.length === 0) {
      txCatSelect.innerHTML = `<option value="">Nenhuma categoria para este pilar</option>`;
    } else {
      txCatSelect.innerHTML = matching
        .map((c) => {
          const limText = c.monthlyLimit ? ` (Meta: R$ ${c.monthlyLimit})` : '';
          return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}${escapeHtml(limText)}</option>`;
        })
        .join('');
      if (matching.some((c) => c.id === prevVal)) txCatSelect.value = prevVal;
    }
  }

  // Filter category dropdown in statement
  const filterCatSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('filter-category'));
  if (filterCatSelect) {
    const prev = state.filterCategory;
    filterCatSelect.innerHTML =
      `<option value="todos">Todas Categorias</option>` +
      state.categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    filterCatSelect.value = prev;
  }

  // Categories list grid inside Category Manager
  const catGrid = document.getElementById('categories-grid');
  const catCount = document.getElementById('cat-count-label');
  const filteredCats = state.categories.filter(
    (c) => state.catListFilter === 'todos' || c.pillar === state.catListFilter
  );
  if (catCount) catCount.textContent = `Categorias Existentes (${filteredCats.length})`;
  if (catGrid) {
    if (filteredCats.length === 0) {
      catGrid.innerHTML = `<div class="empty-inline">Nenhuma categoria cadastrada neste filtro.</div>`;
    } else {
      catGrid.innerHTML = filteredCats
        .map((c) => {
          const limInfo = c.monthlyLimit ? ` · Meta: ${formatCurrency(c.monthlyLimit)}` : '';
          return `
            <div class="list-item-row">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="color-dot" style="background-color:${escapeHtml(c.color || '#10b981')};"></span>
                <div style="min-width:0;">
                  <span class="list-item-title">${escapeHtml(c.name)}</span>
                  <span class="list-item-meta">${escapeHtml(getPillarLabel(c.pillar))}${escapeHtml(limInfo)}</span>
                </div>
              </div>
              <button type="button" class="btn-icon-remove" data-delete-cat="${escapeHtml(c.id)}" title="Excluir categoria">
                Remover
              </button>
            </div>
          `;
        })
        .join('');
    }
  }

  // Filtered & Sorted Transactions Statement
  const txContainer = document.getElementById('transactions-list');
  if (!txContainer) return;

  const filtered = state.transactions
    .filter((tx) => {
      const q = state.filterSearch.trim().toLowerCase();
      const matchSearch =
        !q || tx.description.toLowerCase().includes(q) || (tx.tag || '').toLowerCase().includes(q);
      const matchPillar = state.filterPillar === 'todos' || tx.category === state.filterPillar;
      const matchCat = state.filterCategory === 'todos' || tx.categoryId === state.filterCategory;
      return matchSearch && matchPillar && matchCat;
    })
    .sort((a, b) => {
      if (state.sortKey === 'date') {
        const da = new Date(a.date).getTime();
        const dbDate = new Date(b.date).getTime();
        return state.sortOrder === 'asc' ? da - dbDate : dbDate - da;
      }
      return state.sortOrder === 'asc' ? a.value - b.value : b.value - a.value;
    });

  if (filtered.length === 0) {
    txContainer.innerHTML = `
      <div class="empty-state">
        <p>Nenhum lançamento encontrado</p>
        <span class="meta-text">Adicione despesas no formulário ao lado ou ajuste os filtros selecionados.</span>
      </div>
    `;
  } else {
    txContainer.innerHTML = filtered
      .map((tx) => {
        const linkedCat = state.categories.find((c) => c.id === tx.categoryId);
        const catDot = linkedCat
          ? `<span class="color-dot" style="background-color:${escapeHtml(linkedCat.color || '#10b981')};"></span><span>${escapeHtml(
              linkedCat.name
            )}</span><span aria-hidden="true">·</span>`
          : '';
        const prefix = tx.category === 'investimentos' ? '+' : '-';
        const valueCls = tx.category === 'investimentos' ? 'text-sky' : '';

        return `
          <div class="list-item-row">
            <div>
              <span class="list-item-title">${escapeHtml(tx.description)}</span>
              <span class="list-item-meta">
                <span>${escapeHtml(getPillarLabel(tx.category))}</span>
                <span aria-hidden="true">·</span>
                ${catDot}
                <span class="tabular">${escapeHtml(tx.date)}</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHtml(tx.tag)}</span>
              </span>
            </div>
            <div class="action-cluster">
              <strong class="tabular ${valueCls}">${prefix}${formatCurrency(tx.value)}</strong>
              <button type="button" class="btn-icon-remove" data-delete-tx="${escapeHtml(tx.id)}" title="Remover lançamento">
                Excluir
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

// =============================================================================
// 9. BUDGET GOALS & ALERTS TAB
// =============================================================================
function renderGoalsTab() {
  const totals = computeTotals();

  const subCatTotals = {};
  for (const tx of state.transactions) {
    if (tx.categoryId) {
      subCatTotals[tx.categoryId] = (subCatTotals[tx.categoryId] || 0) + (Number(tx.value) || 0);
    }
  }

  const exceededPillars = computeExceededPillars(totals);
  const nearPillars = state.limits.filter((l) => {
    const spent = totals[l.category] || 0;
    return l.limit > 0 && spent >= l.limit * 0.8 && spent <= l.limit;
  });
  const exceededSubCats = state.categories.filter((c) => {
    const spent = subCatTotals[c.id] || 0;
    return c.monthlyLimit && c.monthlyLimit > 0 && spent > c.monthlyLimit;
  });

  // Alert Center
  const alertCenter = document.getElementById('goals-alert-center');
  if (alertCenter) {
    if (exceededPillars.length === 0 && exceededSubCats.length === 0) {
      let nearHtml = '';
      if (nearPillars.length > 0) {
        nearHtml = `
          <div class="alert-banner alert-warning top-spacing-sm" style="margin-bottom:0;">
            <div>
              <strong>Atenção: Orçamento acima de 80%</strong>
              <p>Você já consumiu mais de 80% do teto em: ${nearPillars
                .map((l) => escapeHtml(getPillarLabel(l.category)))
                .join(', ')}.</p>
            </div>
          </div>
        `;
      }
      alertCenter.innerHTML = `
        <h2 class="section-title">Central de Alertas Orçamentários</h2>
        <div class="alert-banner alert-success top-spacing-sm" style="margin-bottom:0;">
          <div>
            <strong>Orçamentos dentro do planejado</strong>
            <p>Nenhum dos limites mensais por pilar ou categoria específica foi ultrapassado.</p>
          </div>
        </div>
        ${nearHtml}
      `;
    } else {
      const pillarAlerts = exceededPillars
        .map((l) => {
          const spent = totals[l.category] || 0;
          const diff = spent - l.limit;
          return `
            <div class="alert-banner alert-danger" style="margin-bottom:10px;">
              <div>
                <strong>Limite de ${escapeHtml(getPillarLabel(l.category))} Ultrapassado</strong>
                <p>Meta definida: ${formatCurrency(l.limit)} · Consumido: ${formatCurrency(spent)} · Excesso de ${formatCurrency(diff)}.</p>
              </div>
            </div>
          `;
        })
        .join('');

      const subAlerts = exceededSubCats
        .map((c) => {
          const spent = subCatTotals[c.id] || 0;
          const diff = spent - c.monthlyLimit;
          return `
            <div class="alert-banner alert-danger" style="margin-bottom:10px;">
              <div>
                <strong>Categoria ${escapeHtml(c.name)} Ultrapassada</strong>
                <p>Limite: ${formatCurrency(c.monthlyLimit)} · Gasto: ${formatCurrency(spent)} · Excesso de ${formatCurrency(diff)}.</p>
              </div>
            </div>
          `;
        })
        .join('');

      alertCenter.innerHTML = `
        <h2 class="section-title block-spacing">Central de Alertas Orçamentários</h2>
        ${pillarAlerts}
        ${subAlerts}
      `;
    }
  }

  // 3 Pillar Cards
  const pillarsGrid = document.getElementById('pillar-goals-grid');
  if (pillarsGrid) {
    const descriptions = {
      essenciais: 'Moradia, alimentação, contas básicas, transporte e saúde.',
      lazer: 'Restaurantes, delivery, streamings, viagens e estilo de vida.',
      investimentos: 'Ações B3, FIIs, renda fixa e criptomoedas.',
    };

    pillarsGrid.innerHTML = state.limits
      .map((lim) => {
        const spent = totals[lim.category] || 0;
        const pct = lim.limit > 0 ? (spent / lim.limit) * 100 : 0;
        const isExceeded = lim.limit > 0 && spent > lim.limit;
        const isWarn = lim.limit > 0 && pct >= 80 && pct <= 100;
        const isEditing = state.editingPillar === lim.category;
        const barClass = isExceeded ? 'is-danger' : isWarn ? '' : 'is-emerald';

        const limitArea = isEditing
          ? `
            <form class="inline-edit-form" data-save-pillar-form="${escapeHtml(lim.category)}" style="margin-top:0;">
              <input type="number" class="input-field input-mono input-sm" value="${lim.limit}" min="0" step="any" required style="width:100px;" />
              <button type="submit" class="btn-primary btn-sm">Salvar</button>
            </form>
          `
          : `
            <div class="action-cluster">
              <strong class="tabular">${lim.limit > 0 ? formatCurrency(lim.limit) : 'Sem limite'}</strong>
              <button type="button" class="btn-ghost-link" data-edit-pillar="${escapeHtml(lim.category)}">Editar</button>
            </div>
          `;

        return `
          <article class="surface-card goal-card ${isExceeded ? 'is-exceeded' : isWarn ? 'is-warning' : ''}">
            <div>
              <h3 class="section-title">${escapeHtml(getPillarLabel(lim.category))}</h3>
              <p class="section-description">${escapeHtml(descriptions[lim.category] || '')}</p>
            </div>
            <div>
              <div class="split-metrics" style="margin-bottom:10px;">
                <span class="meta-text">Consumido</span>
                <strong class="tabular">${formatCurrency(spent)}</strong>
              </div>
              <div class="goal-limit-box">
                <span class="meta-text">Teto Mensal</span>
                ${limitArea}
              </div>
              <div class="progress-meta">
                <span>Consumo da meta</span>
                <strong class="tabular ${isExceeded ? 'text-danger' : isWarn ? 'text-warning' : 'text-positive'}">${pct.toFixed(1)}%</strong>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${barClass}" style="width: ${Math.min(100, pct)}%"></div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // Subcategories Goals
  const subCount = document.getElementById('subcat-goals-count');
  const subGrid = document.getElementById('subcat-goals-grid');
  if (subCount) subCount.textContent = `${state.categories.length} categorias`;
  if (subGrid) {
    subGrid.innerHTML = state.categories
      .map((cat) => {
        const spent = subCatTotals[cat.id] || 0;
        const limit = Number(cat.monthlyLimit) || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        const isOver = limit > 0 && spent > limit;
        const isEditing = state.editingSubCatId === cat.id;

        const editArea = isEditing
          ? `
            <form class="inline-edit-form" data-save-subcat-form="${escapeHtml(cat.id)}" style="margin-top:0;">
              <input type="number" class="input-field input-mono input-sm" value="${limit}" min="0" step="any" style="width:90px;" />
              <button type="submit" class="btn-primary btn-sm">OK</button>
            </form>
          `
          : `
            <div class="action-cluster">
              <strong class="tabular">${limit > 0 ? formatCurrency(limit) : 'Sem teto'}</strong>
              <button type="button" class="btn-ghost-link" data-edit-subcat="${escapeHtml(cat.id)}">Editar</button>
            </div>
          `;

        return `
          <div class="sub-panel ${isOver ? 'is-exceeded' : ''}" style="${
          isOver ? 'border-color: var(--accent-crimson-border); background-color: var(--accent-crimson-soft);' : ''
        }">
            <div class="split-metrics">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="color-dot" style="background-color:${escapeHtml(cat.color || '#10b981')};"></span>
                <strong style="font-size:0.8125rem;">${escapeHtml(cat.name)}</strong>
              </div>
              <span class="meta-text tabular">Gasto: ${formatCurrency(spent)}</span>
            </div>
            <div class="split-metrics" style="margin-top:10px;align-items:center;">
              <span class="meta-text">Meta</span>
              ${editArea}
            </div>
            ${
              limit > 0
                ? `<div class="progress-track"><div class="progress-fill ${isOver ? 'is-danger' : 'is-emerald'}" style="width:${Math.min(
                    100,
                    pct
                  )}%"></div></div>`
                : ''
            }
          </div>
        `;
      })
      .join('');
  }
}

// =============================================================================
// 10. INVESTIDOR 10 PORTFOLIO TAB
// =============================================================================
function renderInvestmentsTab() {
  const portfolio = computePortfolio();

  document.getElementById('inv-total-cost').textContent = formatCurrency(portfolio.totalCost);
  document.getElementById('inv-total-current').textContent = formatCurrency(portfolio.totalCurrent);

  const elProfit = document.getElementById('inv-total-profit');
  const elYield = document.getElementById('inv-total-yield-pct');
  const sign = portfolio.totalProfit >= 0 ? '+' : '';
  elProfit.textContent = `${sign}${formatCurrency(portfolio.totalProfit)}`;
  elProfit.className = `metric-figure tabular ${portfolio.totalProfit >= 0 ? 'text-positive' : 'text-danger'}`;
  elYield.textContent = `${sign}${portfolio.yieldPercent.toFixed(2)}%`;
  elYield.className = `meta-text tabular ${portfolio.totalProfit >= 0 ? 'text-positive' : 'text-danger'}`;

  document.getElementById('inv-total-dividends').textContent = formatCurrency(portfolio.totalAnnualDividends);
  document.getElementById('inv-avg-dy').textContent = `DY ${portfolio.avgDy.toFixed(1)}% · ${formatCurrency(
    portfolio.monthlyPassive
  )}/mês`;

  // Sync Button & Feedback
  const syncBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-sync-quotes'));
  if (syncBtn) {
    syncBtn.disabled = state.isSyncingQuotes || state.assets.length === 0;
    syncBtn.textContent = state.isSyncingQuotes ? 'Sincronizando...' : 'Sincronizar Cotações';
  }

  const syncFeedback = document.getElementById('inv-sync-feedback');
  if (syncFeedback) {
    if (state.quoteError) {
      syncFeedback.innerHTML = `<span class="text-warning">${escapeHtml(state.quoteError)}</span>`;
    } else if (state.lastQuoteSync) {
      const dt = new Date(state.lastQuoteSync);
      syncFeedback.textContent = `Última sincronização Investidor 10: ${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR')}`;
    } else {
      syncFeedback.textContent = '';
    }
  }

  // Popular Ticker Shortcuts
  const shortcutWrap = document.getElementById('popular-tickers-bar');
  if (shortcutWrap) {
    const currentSym = (/** @type {HTMLInputElement | null} */ (document.getElementById('asset-symbol'))?.value || '')
      .trim()
      .toUpperCase();
    shortcutWrap.innerHTML = POPULAR_TICKERS.map(
      (t) => `
        <button
          type="button"
          class="ticker-btn ${currentSym === t.symbol ? 'is-active' : ''}"
          data-pick-ticker="${escapeHtml(t.symbol)}"
        >
          ${escapeHtml(t.symbol)}
        </button>
      `
    ).join('');
  }

  // Assets Table
  const countLabel = document.getElementById('assets-count-label');
  const tableWrap = document.getElementById('assets-table-wrap');
  const emptyBox = document.getElementById('assets-empty-state');
  const tbody = document.getElementById('assets-table-body');

  if (countLabel) countLabel.textContent = `${state.assets.length} ativos`;
  if (tableWrap && emptyBox && tbody) {
    tableWrap.classList.toggle('is-hidden', state.assets.length === 0);
    emptyBox.classList.toggle('is-hidden', state.assets.length > 0);

    tbody.innerHTML = state.assets
      .map((asset) => {
        const curPrice = asset.currentPrice || asset.buyPrice;
        const cost = asset.quantity * asset.buyPrice;
        const currentVal = asset.quantity * curPrice;
        const profit = currentVal - cost;
        const yieldPct = cost > 0 ? (profit / cost) * 100 : 0;
        const profitSign = profit >= 0 ? '+' : '';
        const changeSign = (asset.changePercent || 0) >= 0 ? '+' : '';
        const ratios =
          asset.pvp !== undefined
            ? `<span class="meta-text tabular">P/VP ${asset.pvp}${asset.pl ? ` · P/L ${asset.pl}` : ''}</span>`
            : '';

        const dyCell =
          asset.dividendYield && asset.dividendYield > 0
            ? `<strong class="tabular text-sky">${asset.dividendYield}%</strong><span class="meta-text tabular">~${formatCurrency(
                (currentVal * (asset.dividendYield / 100)) / 12
              )}/mês</span>`
            : `<span class="meta-text">-</span>`;

        return `
          <tr>
            <td>
              <strong class="tabular">${escapeHtml(asset.symbol)}</strong>
              <span class="meta-text">${escapeHtml(asset.name)} · ${escapeHtml(asset.type.toUpperCase())}</span>
              ${ratios}
            </td>
            <td class="text-right tabular">${asset.quantity}</td>
            <td class="text-right tabular">${formatCurrency(asset.buyPrice)}</td>
            <td class="text-right">
              <strong class="tabular">${formatCurrency(curPrice)}</strong>
              <span class="meta-text tabular ${
                (asset.changePercent || 0) >= 0 ? 'text-positive' : 'text-danger'
              }">${changeSign}${asset.changePercent || 0}%</span>
            </td>
            <td class="text-right">${dyCell}</td>
            <td class="text-right">
              <strong class="tabular ${profit >= 0 ? 'text-positive' : 'text-danger'}">${profitSign}${formatCurrency(
          profit
        )}</strong>
              <span class="meta-text tabular ${profit >= 0 ? 'text-positive' : 'text-danger'}">${profitSign}${yieldPct.toFixed(
          2
        )}%</span>
            </td>
            <td class="text-center">
              <a
                href="${escapeHtml(getInvestidor10Url(asset))}"
                target="_blank"
                rel="noopener noreferrer"
                class="text-link small"
              >
                Abrir
              </a>
            </td>
            <td class="text-center">
              <button type="button" class="btn-icon-remove" data-delete-asset="${escapeHtml(asset.id)}">Remover</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }
}

// =============================================================================
// 11. ADVANCED CALCULATORS TAB
// =============================================================================
function getNumVal(id, fallback = 0) {
  const el = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
  const v = el ? Number(el.value) : fallback;
  return Number.isFinite(v) ? v : fallback;
}

function renderCalculatorsTab() {
  const titles = {
    compound: ['Simulador de Juros Compostos', 'Veja o efeito exponencial dos aportes recorrentes ao longo do prazo.'],
    million: ['Planejador rumo ao Primeiro Milhão', 'Ajuste capital inicial, aporte mensal, taxa anual e prazo desejado.'],
    independence: ['Independência Financeira (Regra dos 4%)', 'Estime o patrimônio necessário para cobrir seu custo de vida com renda passiva.'],
    simple: ['Calculadora de Juros Simples', 'Cálculo linear de juros sobre o capital inicial sem capitalização composta.'],
    anticipation: ['Antecipação de Fluxo de Caixa', 'Compare o desconto comercial simples e o desconto racional composto.'],
  };

  document.getElementById('calc-pane-title').textContent = titles[state.calcMode][0];
  document.getElementById('calc-pane-desc').textContent = titles[state.calcMode][1];

  document.querySelectorAll('.calc-inputs-panel').forEach((panel) => {
    panel.classList.toggle('is-hidden', panel.id !== `calc-inputs-${state.calcMode}`);
  });

  let labels = [];
  let seriesPrimary = [];
  let seriesSecondary = [];
  let primaryName = 'Patrimônio Total';
  let secondaryName = 'Total Aportado';

  if (state.calcMode === 'compound') {
    const initial = getNumVal('ci-initial', 10000);
    const contrib = getNumVal('ci-contrib', 500);
    const rate = getNumVal('ci-rate', 11.5);
    const years = Math.max(1, Math.min(50, getNumVal('ci-years', 10)));

    document.getElementById('ci-initial-disp').textContent = formatCurrency(initial);
    document.getElementById('ci-contrib-disp').textContent = formatCurrency(contrib);

    const mRate = Math.pow(1 + rate / 100, 1 / 12) - 1;
    let bal = initial;
    let totContrib = initial;

    labels.push('Ano 0');
    seriesPrimary.push(Math.round(bal));
    seriesSecondary.push(Math.round(totContrib));

    for (let m = 1; m <= years * 12; m++) {
      bal = bal * (1 + mRate) + contrib;
      totContrib += contrib;
      if (m % 12 === 0) {
        labels.push(`Ano ${m / 12}`);
        seriesPrimary.push(Math.round(bal));
        seriesSecondary.push(Math.round(totContrib));
      }
    }

    const totalJuros = bal - totContrib;
    document.getElementById('calc-res-1-label').textContent = 'Montante Total Acumulado';
    document.getElementById('calc-res-1-val').textContent = formatCurrency(bal);
    document.getElementById('calc-res-1-sub').textContent = `Em ${years} anos a ${rate}% a.a.`;

    document.getElementById('calc-res-2-label').textContent = 'Total em Juros Compostos';
    document.getElementById('calc-res-2-val').textContent = formatCurrency(totalJuros);
    document.getElementById('calc-res-2-sub').textContent = `Aportado: ${formatCurrency(totContrib)}`;

    document.getElementById('calc-chart-title').textContent = 'Curva de Juros Compostos';
    document.getElementById('calc-chart-subtitle').textContent = 'Patrimônio acumulado vs. capital investido.';
  } else if (state.calcMode === 'million') {
    const initial = getNumVal('mil-initial', 5000);
    const contrib = getNumVal('mil-contrib', 800);
    const rate = Math.max(0.5, getNumVal('mil-rate', 12));
    const targetYears = Math.max(1, Math.min(50, getNumVal('mil-target-years', 15)));

    document.getElementById('mil-initial-disp').textContent = formatCurrency(initial);
    document.getElementById('mil-contrib-disp').textContent = formatCurrency(contrib);

    const mRate = Math.pow(1 + rate / 100, 1 / 12) - 1;
    let bal = initial;
    let totContrib = initial;
    let months = 0;

    labels.push('Ano 0');
    seriesPrimary.push(Math.round(bal));
    seriesSecondary.push(Math.round(totContrib));

    while (bal < 1000000 && months < 720) {
      months++;
      bal = bal * (1 + mRate) + contrib;
      totContrib += contrib;
      if (months % 12 === 0 || bal >= 1000000) {
        labels.push(`Ano ${Math.ceil(months / 12)}`);
        seriesPrimary.push(Math.round(bal));
        seriesSecondary.push(Math.round(totContrib));
      }
    }

    // Calculate required monthly contribution for the chosen targetYears
    const targetMonths = targetYears * 12;
    const futureInitial = initial * Math.pow(1 + mRate, targetMonths);
    const remainingNeeded = Math.max(0, 1000000 - futureInitial);
    const requiredContrib =
      mRate > 0 ? (remainingNeeded * mRate) / (Math.pow(1 + mRate, targetMonths) - 1) : remainingNeeded / targetMonths;

    document.getElementById('calc-res-1-label').textContent = 'Tempo até R$ 1.000.000';
    document.getElementById('calc-res-1-val').textContent = `${(months / 12).toFixed(1)} anos`;
    document.getElementById('calc-res-1-sub').textContent = `${months} meses com aporte de ${formatCurrency(contrib)}`;

    document.getElementById('calc-res-2-label').textContent = `Aporte para atingir em ${targetYears} anos`;
    document.getElementById('calc-res-2-val').textContent = formatCurrency(requiredContrib);
    document.getElementById('calc-res-2-sub').textContent = `Juros no prazo atual: ${formatCurrency(
      Math.max(0, bal - totContrib)
    )}`;

    document.getElementById('calc-chart-title').textContent = 'Jornada ao Primeiro Milhão';
    document.getElementById('calc-chart-subtitle').textContent = 'Evolução até atingir R$ 1.000.000,00.';
  } else if (state.calcMode === 'independence') {
    const expense = getNumVal('ind-expense', 5000);
    const withdrawal = Math.max(1, getNumVal('ind-withdrawal', 4));
    const realRate = Math.max(0.5, getNumVal('ind-real-rate', 6.5));
    const current = getNumVal('ind-current', 50000);
    const contrib = getNumVal('ind-contrib', 1000);

    document.getElementById('ind-expense-disp').textContent = formatCurrency(expense);

    const requiredCapital = (expense * 12) / (withdrawal / 100);
    const mRate = Math.pow(1 + realRate / 100, 1 / 12) - 1;
    let bal = current;
    let months = 0;

    labels.push('Ano 0');
    seriesPrimary.push(Math.round(bal));
    seriesSecondary.push(Math.round(requiredCapital));
    primaryName = 'Patrimônio Projetado';
    secondaryName = 'Meta de Independência';

    while (bal < requiredCapital && months < 600) {
      months++;
      bal = bal * (1 + mRate) + contrib;
      if (months % 12 === 0 || bal >= requiredCapital) {
        labels.push(`Ano ${Math.ceil(months / 12)}`);
        seriesPrimary.push(Math.round(bal));
        seriesSecondary.push(Math.round(requiredCapital));
      }
    }

    const achievedPct = Math.min(100, (current / requiredCapital) * 100);
    document.getElementById('calc-res-1-label').textContent = 'Patrimônio Necessário';
    document.getElementById('calc-res-1-val').textContent = formatCurrency(requiredCapital);
    document.getElementById('calc-res-1-sub').textContent = `Gera ${formatCurrency(expense)}/mês com retirada de ${withdrawal}%`;

    document.getElementById('calc-res-2-label').textContent = 'Prazo Estimado';
    document.getElementById('calc-res-2-val').textContent =
      months >= 600 ? 'Mais de 50 anos' : `${(months / 12).toFixed(1)} anos`;
    document.getElementById('calc-res-2-sub').textContent = `Já acumulou ${achievedPct.toFixed(1)}% da meta`;

    document.getElementById('calc-chart-title').textContent = 'Projeção de Independência Financeira';
    document.getElementById('calc-chart-subtitle').textContent = 'Convergência do patrimônio rumo à liberdade financeira.';
  } else if (state.calcMode === 'simple') {
    const initial = getNumVal('si-initial', 5000);
    const rate = getNumVal('si-rate', 1);
    const months = Math.max(1, Math.min(360, getNumVal('si-months', 24)));

    const monthlyInterest = initial * (rate / 100);
    const totalInterest = monthlyInterest * months;
    const total = initial + totalInterest;

    const step = Math.max(1, Math.floor(months / 12));
    for (let m = 0; m <= months; m += step) {
      labels.push(`Mês ${m}`);
      seriesPrimary.push(Math.round(initial + monthlyInterest * m));
      seriesSecondary.push(Math.round(initial));
    }
    if (months % step !== 0) {
      labels.push(`Mês ${months}`);
      seriesPrimary.push(Math.round(total));
      seriesSecondary.push(Math.round(initial));
    }

    document.getElementById('calc-res-1-label').textContent = 'Montante Final (Juros Simples)';
    document.getElementById('calc-res-1-val').textContent = formatCurrency(total);
    document.getElementById('calc-res-1-sub').textContent = `Em ${months} meses a ${rate}% a.m.`;

    document.getElementById('calc-res-2-label').textContent = 'Juros Lineares Acumulados';
    document.getElementById('calc-res-2-val').textContent = formatCurrency(totalInterest);
    document.getElementById('calc-res-2-sub').textContent = `Rentabilidade bruta de ${
      initial > 0 ? ((totalInterest / initial) * 100).toFixed(1) : '0'
    }%`;

    document.getElementById('calc-chart-title').textContent = 'Crescimento Linear (Juros Simples)';
    document.getElementById('calc-chart-subtitle').textContent = 'Evolução mês a mês sem capitalização sobre juros.';
  } else if (state.calcMode === 'anticipation') {
    const nominal = getNumVal('ant-value', 10000);
    const rate = getNumVal('ant-rate', 2.5);
    const months = Math.max(1, Math.min(120, getNumVal('ant-months', 3)));
    const r = rate / 100;

    let presentValue = 0;
    let discountValue = 0;
    let effectiveRate = 0;

    if (state.antType === 'comercial') {
      discountValue = nominal * r * months;
      presentValue = Math.max(0, nominal - discountValue);
      effectiveRate = presentValue > 0 ? (discountValue / presentValue) * 100 : 100;
    } else {
      presentValue = nominal / Math.pow(1 + r, months);
      discountValue = nominal - presentValue;
      effectiveRate = presentValue > 0 ? (Math.pow(nominal / presentValue, 1 / months) - 1) * 100 : 0;
    }

    primaryName = 'Valor Líquido Recebido';
    secondaryName = 'Valor Nominal Futuro';
    for (let m = 1; m <= months; m++) {
      const pvStep = state.antType === 'comercial' ? Math.max(0, nominal - nominal * r * m) : nominal / Math.pow(1 + r, m);
      labels.push(`${m} ${m === 1 ? 'mês' : 'meses'}`);
      seriesPrimary.push(Math.round(pvStep));
      seriesSecondary.push(Math.round(nominal));
    }

    document.getElementById('calc-res-1-label').textContent = 'Valor Líquido Recebido Hoje';
    document.getElementById('calc-res-1-val').textContent = formatCurrency(presentValue);
    document.getElementById('calc-res-1-sub').textContent = `Antecipação de ${months} meses`;

    document.getElementById('calc-res-2-label').textContent = 'Custo do Desconto';
    document.getElementById('calc-res-2-val').textContent = formatCurrency(discountValue);
    document.getElementById('calc-res-2-sub').textContent = `Taxa efetiva de ${effectiveRate.toFixed(2)}%`;

    document.getElementById('calc-chart-title').textContent = 'Impacto da Antecipação por Prazo';
    document.getElementById('calc-chart-subtitle').textContent = 'Comparação entre valor líquido recebido e valor nominal.';
  }

  renderCalculatorChart(labels, seriesPrimary, seriesSecondary, primaryName, secondaryName);
}

function renderCalculatorChart(labels, primaryData, secondaryData, primaryName, secondaryName) {
  const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('chart-calculator'));
  if (!canvas) return;

  if (calculatorChart) {
    calculatorChart.destroy();
  }

  calculatorChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: primaryName,
          data: primaryData,
          borderColor: '#059669',
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
          fill: true,
          tension: 0.25,
          borderWidth: 2,
          pointRadius: 2,
        },
        {
          label: secondaryName,
          data: secondaryData,
          borderColor: '#64748b',
          borderDash: [5, 5],
          fill: false,
          tension: 0.1,
          borderWidth: 1.5,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          ticks: {
            callback: (v) => `R$ ${Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(0)}k` : v}`,
          },
          grid: { color: '#f1f5f9' },
        },
        x: {
          grid: { display: false },
        },
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw))}`,
          },
        },
      },
    },
  });
}

// =============================================================================
// 12. NAVIGATION & FULL RENDER ORCHESTRATOR
// =============================================================================
function setActiveTab(tabId) {
  state.activeTab = tabId;

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tabId);
  });

  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `view-${tabId}`);
  });

  renderAll();
}

function renderAll() {
  renderAuthHeader();
  if (state.activeTab === 'dashboard') renderDashboard();
  else if (state.activeTab === 'expenses') renderExpensesTab();
  else if (state.activeTab === 'goals') renderGoalsTab();
  else if (state.activeTab === 'investments') renderInvestmentsTab();
  else if (state.activeTab === 'calculators') renderCalculatorsTab();
}

// =============================================================================
// 13. EVENT LISTENERS & BOOTSTRAP
// =============================================================================
function initApp() {
  const txDateInput = /** @type {HTMLInputElement | null} */ (document.getElementById('tx-date'));
  if (txDateInput && !txDateInput.value) txDateInput.value = getTodayDateString();

  // Tab navigation
  document.querySelectorAll('[data-tab], [data-goto-tab], [data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const target = el.getAttribute('data-tab') || el.getAttribute('data-goto-tab') || el.getAttribute('data-nav');
      if (target) setActiveTab(target);
    });
  });

  // Income inline editor
  document.getElementById('btn-edit-income')?.addEventListener('click', () => {
    const inp = /** @type {HTMLInputElement | null} */ (document.getElementById('input-income-edit'));
    if (inp) inp.value = String(state.income);
    document.getElementById('income-display-mode')?.classList.add('is-hidden');
    document.getElementById('income-edit-form')?.classList.remove('is-hidden');
  });

  document.getElementById('btn-cancel-income')?.addEventListener('click', () => {
    document.getElementById('income-edit-form')?.classList.add('is-hidden');
    document.getElementById('income-display-mode')?.classList.remove('is-hidden');
  });

  document.getElementById('income-edit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = /** @type {HTMLInputElement | null} */ (document.getElementById('input-income-edit'));
    const val = Number(inp?.value);
    if (Number.isFinite(val) && val >= 0) {
      state.income = val;
      persistLocal();
      if (state.user) saveIncomeToDb(state.user.uid, val);
    }
    document.getElementById('income-edit-form')?.classList.add('is-hidden');
    document.getElementById('income-display-mode')?.classList.remove('is-hidden');
    renderDashboard();
  });

  // Unified calc view filter
  document.querySelectorAll('[data-calc-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.calcFilter = btn.getAttribute('data-calc-filter') || 'all';
      document.querySelectorAll('[data-calc-filter]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
      renderDashboard();
    });
  });

  // Dashboard interactive sliders
  document.getElementById('sim-cut-lazer')?.addEventListener('input', (e) => {
    state.simCutLazerPct = Number(/** @type {HTMLInputElement} */ (e.target).value);
    renderDashboard();
  });

  document.getElementById('dash-sim-aporte')?.addEventListener('input', (e) => {
    state.customMonthlyAporte = Number(/** @type {HTMLInputElement} */ (e.target).value);
    renderDashboard();
  });

  document.getElementById('dash-sim-rate')?.addEventListener('input', (e) => {
    state.simAnnualRate = Number(/** @type {HTMLInputElement} */ (e.target).value);
    renderDashboard();
  });

  // Category Manager toggle
  const catPanel = document.getElementById('category-manager-panel');
  document.getElementById('btn-toggle-cat-manager')?.addEventListener('click', () => {
    catPanel?.classList.toggle('is-hidden');
  });
  document.getElementById('btn-close-cat-manager')?.addEventListener('click', () => {
    catPanel?.classList.add('is-hidden');
  });
  document.getElementById('btn-open-cat-from-form')?.addEventListener('click', () => {
    catPanel?.classList.remove('is-hidden');
  });

  // Category Pillar Selector
  document.querySelectorAll('[data-cat-pillar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catPillar = btn.getAttribute('data-cat-pillar') || 'essenciais';
      document.querySelectorAll('[data-cat-pillar]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
    });
  });

  // Category Color Swatches
  document.getElementById('cat-color-swatches')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const color = target.getAttribute('data-pick-color');
    if (color) {
      state.catColor = color;
      renderExpensesTab();
    }
  });

  // Category Filter Tabs
  document.querySelectorAll('[data-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catListFilter = btn.getAttribute('data-cat-filter') || 'todos';
      document.querySelectorAll('[data-cat-filter]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
      renderExpensesTab();
    });
  });

  // Create New Category
  document.getElementById('form-new-category')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = /** @type {HTMLInputElement} */ (document.getElementById('cat-name'));
    const limitInput = /** @type {HTMLInputElement} */ (document.getElementById('cat-limit'));
    const errBox = document.getElementById('cat-error-msg');
    const name = nameInput.value.trim();

    if (!name) return;
    if (state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      if (errBox) {
        errBox.textContent = 'Já existe uma categoria com este nome.';
        errBox.classList.remove('is-hidden');
      }
      return;
    }

    if (errBox) errBox.classList.add('is-hidden');

    const newCat = {
      id: `cat-${Date.now()}`,
      name,
      pillar: state.catPillar,
      color: state.catColor,
      monthlyLimit: limitInput.value ? Number(limitInput.value) : undefined,
    };

    state.categories.push(newCat);
    persistLocal();
    if (state.user) saveCategoryToDb(state.user.uid, newCat);

    nameInput.value = '';
    limitInput.value = '';
    renderExpensesTab();
  });

  // Delete Category
  document.getElementById('categories-grid')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const id = target.getAttribute('data-delete-cat');
    if (id) {
      state.categories = state.categories.filter((c) => c.id !== id);
      persistLocal();
      if (state.user) deleteCategoryFromDb(state.user.uid, id);
      renderExpensesTab();
    }
  });

  // Transaction Pillar Selector
  document.querySelectorAll('[data-tx-pillar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.txPillar = btn.getAttribute('data-tx-pillar') || 'essenciais';
      document.querySelectorAll('[data-tx-pillar]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
      renderExpensesTab();
    });
  });

  // Add Transaction
  document.getElementById('form-new-transaction')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const desc = /** @type {HTMLInputElement} */ (document.getElementById('tx-description'));
    const val = /** @type {HTMLInputElement} */ (document.getElementById('tx-value'));
    const date = /** @type {HTMLInputElement} */ (document.getElementById('tx-date'));
    const catSel = /** @type {HTMLSelectElement} */ (document.getElementById('tx-category-select'));
    const customTag = /** @type {HTMLInputElement} */ (document.getElementById('tx-custom-tag'));

    if (!desc.value.trim() || !val.value) return;
    const catObj = state.categories.find((c) => c.id === catSel.value);

    const newTx = {
      id: `tx-${Date.now()}`,
      description: desc.value.trim(),
      value: Number(val.value),
      date: date.value || getTodayDateString(),
      category: state.txPillar,
      categoryId: catSel.value || undefined,
      tag: customTag.value.trim() || (catObj ? catObj.name : getPillarLabel(state.txPillar)),
    };

    state.transactions.push(newTx);
    persistLocal();
    if (state.user) saveTransactionToDb(state.user.uid, newTx);

    desc.value = '';
    val.value = '';
    customTag.value = '';
    renderAll();
  });

  // Delete Transaction & Statement Filters
  document.getElementById('transactions-list')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const id = target.getAttribute('data-delete-tx');
    if (id) {
      state.transactions = state.transactions.filter((t) => t.id !== id);
      persistLocal();
      if (state.user) deleteTransactionFromDb(state.user.uid, id);
      renderAll();
    }
  });

  document.getElementById('filter-search')?.addEventListener('input', (e) => {
    state.filterSearch = /** @type {HTMLInputElement} */ (e.target).value;
    renderExpensesTab();
  });
  document.getElementById('filter-pillar')?.addEventListener('change', (e) => {
    state.filterPillar = /** @type {HTMLSelectElement} */ (e.target).value;
    renderExpensesTab();
  });
  document.getElementById('filter-category')?.addEventListener('change', (e) => {
    state.filterCategory = /** @type {HTMLSelectElement} */ (e.target).value;
    renderExpensesTab();
  });
  document.getElementById('btn-sort-key')?.addEventListener('click', (e) => {
    state.sortKey = state.sortKey === 'date' ? 'value' : 'date';
    /** @type {HTMLElement} */ (e.target).textContent = state.sortKey === 'date' ? 'Data' : 'Valor';
    renderExpensesTab();
  });
  document.getElementById('btn-sort-order')?.addEventListener('click', (e) => {
    state.sortOrder = state.sortOrder === 'desc' ? 'asc' : 'desc';
    /** @type {HTMLElement} */ (e.target).textContent = state.sortOrder.toUpperCase();
    renderExpensesTab();
  });

  // Goals inline edits (pillars + subcategories)
  document.getElementById('pillar-goals-grid')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const pillar = target.getAttribute('data-edit-pillar');
    if (pillar) {
      state.editingPillar = pillar;
      renderGoalsTab();
    }
  });

  document.getElementById('pillar-goals-grid')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = /** @type {HTMLFormElement} */ (e.target);
    const pillar = form.getAttribute('data-save-pillar-form');
    const inp = /** @type {HTMLInputElement | null} */ (form.querySelector('input'));
    const val = Number(inp?.value);
    if (pillar && Number.isFinite(val) && val >= 0) {
      state.limits = state.limits.map((l) => (l.category === pillar ? { ...l, limit: val } : l));
      state.editingPillar = null;
      persistLocal();
      if (state.user) saveBudgetLimitToDb(state.user.uid, { category: pillar, limit: val });
      renderAll();
    }
  });

  document.getElementById('subcat-goals-grid')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const id = target.getAttribute('data-edit-subcat');
    if (id) {
      state.editingSubCatId = id;
      renderGoalsTab();
    }
  });

  document.getElementById('subcat-goals-grid')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = /** @type {HTMLFormElement} */ (e.target);
    const id = form.getAttribute('data-save-subcat-form');
    const inp = /** @type {HTMLInputElement | null} */ (form.querySelector('input'));
    const val = Number(inp?.value);
    if (id && Number.isFinite(val) && val >= 0) {
      state.categories = state.categories.map((c) => {
        if (c.id === id) {
          const updated = { ...c, monthlyLimit: val };
          if (state.user) saveCategoryToDb(state.user.uid, updated);
          return updated;
        }
        return c;
      });
      state.editingSubCatId = null;
      persistLocal();
      renderGoalsTab();
    }
  });

  // Investments Tab & Investidor 10 Sync
  document.getElementById('btn-sync-quotes')?.addEventListener('click', syncInvestidor10Quotes);

  document.getElementById('popular-tickers-bar')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const sym = target.getAttribute('data-pick-ticker');
    const found = POPULAR_TICKERS.find((t) => t.symbol === sym);
    if (found) {
      /** @type {HTMLInputElement} */ (document.getElementById('asset-symbol')).value = found.symbol;
      /** @type {HTMLInputElement} */ (document.getElementById('asset-name')).value = found.name;
      /** @type {HTMLSelectElement} */ (document.getElementById('asset-type')).value = found.type;
      renderInvestmentsTab();
    }
  });

  document.getElementById('form-new-asset')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const symEl = /** @type {HTMLInputElement} */ (document.getElementById('asset-symbol'));
    const nameEl = /** @type {HTMLInputElement} */ (document.getElementById('asset-name'));
    const typeEl = /** @type {HTMLSelectElement} */ (document.getElementById('asset-type'));
    const qtyEl = /** @type {HTMLInputElement} */ (document.getElementById('asset-qty'));
    const priceEl = /** @type {HTMLInputElement} */ (document.getElementById('asset-buy-price'));

    const symbol = symEl.value.trim().toUpperCase();
    if (!symbol || !qtyEl.value || !priceEl.value) return;

    const newAsset = {
      id: `asset-${Date.now()}`,
      symbol,
      name: nameEl.value.trim() || symbol,
      type: typeEl.value,
      quantity: Number(qtyEl.value),
      buyPrice: Number(priceEl.value),
      currentPrice: Number(priceEl.value),
      changePercent: 0,
    };

    state.assets.push(newAsset);
    persistLocal();
    if (state.user) saveAssetToDb(state.user.uid, newAsset);

    symEl.value = '';
    nameEl.value = '';
    qtyEl.value = '';
    priceEl.value = '';

    renderInvestmentsTab();
    syncInvestidor10Quotes();
  });

  document.getElementById('assets-table-body')?.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const id = target.getAttribute('data-delete-asset');
    if (id) {
      state.assets = state.assets.filter((a) => a.id !== id);
      persistLocal();
      if (state.user) deleteAssetFromDb(state.user.uid, id);
      renderAll();
    }
  });

  // Calculators Mode Switching & Live Inputs
  document.querySelectorAll('[data-calc-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.calcMode = btn.getAttribute('data-calc-mode') || 'compound';
      document.querySelectorAll('[data-calc-mode]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
      renderCalculatorsTab();
    });
  });

  document.querySelectorAll('[data-ant-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.antType = btn.getAttribute('data-ant-type') || 'comercial';
      document.querySelectorAll('[data-ant-type]').forEach((b) =>
        b.classList.toggle('is-active', b === btn)
      );
      renderCalculatorsTab();
    });
  });

  // Sync range <-> number inputs for Compound Interest and First Million
  const pairs = [
    ['ci-initial-range', 'ci-initial'],
    ['ci-contrib-range', 'ci-contrib'],
    ['mil-initial-range', 'mil-initial'],
    ['mil-contrib-range', 'mil-contrib'],
  ];
  for (const [rangeId, numId] of pairs) {
    const rEl = /** @type {HTMLInputElement | null} */ (document.getElementById(rangeId));
    const nEl = /** @type {HTMLInputElement | null} */ (document.getElementById(numId));
    rEl?.addEventListener('input', () => {
      if (nEl) nEl.value = rEl.value;
      renderCalculatorsTab();
    });
    nEl?.addEventListener('input', () => {
      if (rEl) rEl.value = nEl.value;
      renderCalculatorsTab();
    });
  }

  document.querySelectorAll('.calc-inputs-panel input').forEach((inp) => {
    inp.addEventListener('input', renderCalculatorsTab);
  });

  // Auth listener
  onAuthStateChanged(auth, async (currentUser) => {
    if (state.unsubFirestore) {
      state.unsubFirestore();
      state.unsubFirestore = null;
    }
    state.user = currentUser;
    renderAuthHeader();

    if (currentUser) {
      await seedInitialUserData(currentUser.uid);
      state.unsubFirestore = subscribeToFirestore(currentUser.uid);
    }
    renderAll();
  });

  // Initial Render + Initial Quote Sync
  renderAll();
  if (state.assets.length > 0) {
    syncInvestidor10Quotes();
  }
}

document.addEventListener('DOMContentLoaded', initApp);
