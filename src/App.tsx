import {useEffect, useMemo, useState} from 'react';
import {
  Boxes,
  Download,
  LogIn,
  Moon,
  Shield,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import {AdminPanelView} from './components/AdminPanelView';
import {ArchitectureView} from './components/ArchitectureView';
import {InstallView} from './components/InstallView';
import {LoginView} from './components/LoginView';
import {MiniStoreView} from './components/MiniStoreView';
import type {
  AppTab,
  BotSettings,
  CatalogApp,
  CatalogSnapshot,
  LedgerRecord,
  MemberRecord,
  OrderRecord,
  SessionPolicy,
  ThemeMode,
} from './types';

function makeToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const INITIAL_NOW = Math.floor(Date.now() / 1000);

const INITIAL_MEMBERS: MemberRecord[] = [
  {
    uid: 1,
    tg_id: 482910442,
    handle: 'alex_ios',
    display: 'Алексей Морозов',
    balance: 650,
    devices: 2,
    purchases: 1,
    downloads: 1,
    active: true,
    seen: INITIAL_NOW - 120,
  },
  {
    uid: 2,
    tg_id: 719334108,
    handle: 'maria_dev',
    display: 'Мария Соколова',
    balance: 420,
    devices: 1,
    purchases: 0,
    downloads: 0,
    active: true,
    seen: INITIAL_NOW - 1800,
  },
];

const INITIAL_LEDGER: LedgerRecord[] = [
  {
    id: 1,
    uid: 1,
    tg_id: 482910442,
    delta: 500,
    kind: 'topup',
    note: 'Пополнение Telegram Stars',
    stamp: INITIAL_NOW - 7200,
  },
  {
    id: 2,
    uid: 1,
    tg_id: 482910442,
    delta: 300,
    kind: 'topup',
    note: 'Пополнение Telegram Stars',
    stamp: INITIAL_NOW - 3600,
  },
];

export default function App() {
  const [tab, setTab] = useState<AppTab>('arch');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('reppio-theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [catalog, setCatalog] = useState<CatalogSnapshot | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [toast, setToast] = useState<string | null>(null);

  const [prices, setPrices] = useState<Record<string, number>>({});
  const [settings, setSettings] = useState<BotSettings>({
    name: 'reppio_bot',
    support: 'reppio_support',
    defaultPrice: 190,
    live: true,
    sales: true,
  });
  const [policy, setPolicy] = useState<SessionPolicy>({n: 3, unit: 'months'});
  const [members, setMembers] = useState<MemberRecord[]>(INITIAL_MEMBERS);
  const [ledger, setLedger] = useState<LedgerRecord[]>(INITIAL_LEDGER);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [activeInstallOrderId, setActiveInstallOrderId] = useState<number | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('reppio-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetch('/api/catalog')
      .then((r) => r.json())
      .then((data: CatalogSnapshot) => setCatalog(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const apps = useMemo<CatalogApp[]>(() => {
    if (!catalog?.apps) return [];
    return Object.values(catalog.apps).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }, [catalog]);

  const currentUser = members[0];
  const activeInstallOrder = orders.find((o) => o.id === activeInstallOrderId) || orders[0] || null;
  const logoSrc = theme === 'light' ? '/brand/logo-light.webp' : '/brand/logo-dark.webp';

  const handleTopUp = (amount: number) => {
    const stamp = Math.floor(Date.now() / 1000);
    setMembers((prev) =>
      prev.map((m) => (m.uid === 1 ? {...m, balance: m.balance + amount} : m)),
    );
    setLedger((prev) => [
      {
        id: prev.length + 1,
        uid: 1,
        tg_id: currentUser.tg_id,
        delta: amount,
        kind: 'topup',
        note: 'Пополнение Telegram Stars (XTR)',
        stamp,
      },
      ...prev,
    ]);
    showToast(`Зачислено +${amount} ★`);
  };

  const handlePurchase = (app: CatalogApp, price: number) => {
    if (currentUser.balance < price) {
      showToast('Недостаточно звёзд на балансе');
      return;
    }
    const stamp = Math.floor(Date.now() / 1000);
    const id = orders.length + 1;
    const ord: OrderRecord = {
      id,
      uid: 1,
      tg_id: currentUser.tg_id,
      handle: currentUser.handle,
      appId: app.id,
      title: app.name,
      bundle: app.bundle,
      version: app.version,
      icon: app.icon,
      price,
      created: stamp,
      expires: stamp + 3600,
      completedAt: null,
      refunded: null,
      installToken: makeToken(),
    };
    setOrders((prev) => [ord, ...prev]);
    setMembers((prev) =>
      prev.map((m) =>
        m.uid === 1 ? {...m, balance: m.balance - price, purchases: m.purchases + 1} : m,
      ),
    );
    setLedger((prev) => [
      {
        id: prev.length + 1,
        uid: 1,
        tg_id: currentUser.tg_id,
        delta: -price,
        kind: 'purchase',
        note: app.name,
        stamp,
      },
      ...prev,
    ]);
    setActiveInstallOrderId(ord.id);
    showToast(`Заказ №${id} оформлен · 60 минут на установку`);
  };

  const handleRefundOrder = (orderId: number) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.refunded) return;
    const stamp = Math.floor(Date.now() / 1000);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? {...o, refunded: stamp} : o)),
    );
    setMembers((prev) =>
      prev.map((m) => (m.uid === target.uid ? {...m, balance: m.balance + target.price} : m)),
    );
    setLedger((prev) => [
      {
        id: prev.length + 1,
        uid: target.uid,
        tg_id: target.tg_id,
        delta: target.price,
        kind: 'refund',
        note: `Возврат: ${target.title}`,
        stamp,
      },
      ...prev,
    ]);
    showToast(`Возврат ${target.price} ★ выполнен`);
  };

  const handleCompleteInstall = (orderId: number) => {
    const stamp = Math.floor(Date.now() / 1000);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? {...o, completedAt: stamp} : o)),
    );
    setMembers((prev) =>
      prev.map((m) => (m.uid === 1 ? {...m, downloads: m.downloads + 1} : m)),
    );
    showToast('IPA передан полностью, заказ закрыт');
  };

  const navItems: Array<{id: AppTab; label: string; icon: typeof Boxes}> = [
    {id: 'arch', label: 'Архитектура Go', icon: Boxes},
    {id: 'mini', label: 'Магазин', icon: ShoppingBag},
    {id: 'login', label: 'Вход', icon: LogIn},
    {id: 'panel', label: 'Админка', icon: Shield},
    {id: 'install', label: 'Установка', icon: Download},
  ];

  return (
    <div className="min-h-screen" style={{background: 'var(--rp-bg)', color: 'var(--rp-text)'}}>
      {/* Clean Single-Row Top Header */}
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          background: 'color-mix(in srgb, var(--rp-card) 88%, transparent)',
          borderColor: 'var(--rp-line)',
        }}
      >
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img src={logoSrc} alt="Reppio" className="rp-logo h-9 w-9" />
            <div>
              <div className="text-[17px] leading-none font-bold tracking-tight">Reppio</div>
              <div className="mt-0.5 text-[11px]" style={{color: 'var(--rp-soft)'}}>
                Unified Go Service
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-1 rounded-xl p-1" style={{background: 'var(--rp-raised)'}}>
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                    style={
                      active
                        ? {background: 'var(--rp-selected)', color: 'var(--rp-text)'}
                        : {color: 'var(--rp-soft)'}
                    }
                  >
                    <Icon className="h-3.5 w-3.5" style={active ? {color: 'var(--rp-accent)'} : undefined} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label="Сменить тему"
              className="grid h-9 w-9 place-items-center rounded-full border transition cursor-pointer"
              style={{
                background: 'var(--rp-card)',
                borderColor: 'var(--rp-line)',
                color: 'var(--rp-accent)',
              }}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-6">
        {tab === 'arch' ? <ArchitectureView /> : null}
        {tab === 'mini' ? (
          <MiniStoreView
            apps={apps}
            release={catalog?.release || ''}
            prices={prices}
            defaultPrice={settings.defaultPrice}
            salesOpen={settings.sales}
            balance={currentUser.balance}
            orders={orders}
            now={now}
            logoSrc={logoSrc}
            onTopUp={handleTopUp}
            onPurchase={handlePurchase}
            onOpenInstall={(ord) => {
              setActiveInstallOrderId(ord.id);
              setTab('install');
            }}
          />
        ) : null}
        {tab === 'login' ? (
          <LoginView
            theme={theme}
            logoSrc={logoSrc}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            onBackToPurchase={() => setTab('mini')}
          />
        ) : null}
        {tab === 'panel' ? (
          <AdminPanelView
            apps={apps}
            prices={prices}
            members={members}
            orders={orders}
            ledger={ledger}
            settings={settings}
            policy={policy}
            onUpdatePrice={(id, price) => {
              setPrices((prev) => ({...prev, [id]: price}));
              showToast(`Цена обновлена: ${price} ★`);
            }}
            onRefundOrder={handleRefundOrder}
            onSaveSettings={(next) => {
              setSettings(next);
              showToast('Настройки Reppio сохранены');
            }}
            onSavePolicy={(next) => {
              setPolicy(next);
              showToast(`Срок сеансов: ${next.n} ${next.unit === 'months' ? 'мес.' : 'дн.'}`);
            }}
            onToggleMember={(uid) => {
              setMembers((prev) =>
                prev.map((m) => (m.uid === uid ? {...m, active: !m.active} : m)),
              );
              showToast('Статус профиля обновлён');
            }}
          />
        ) : null}
        {tab === 'install' ? (
          <InstallView
            order={activeInstallOrder}
            now={now}
            logoSrc={logoSrc}
            onComplete={handleCompleteInstall}
            onBackToStore={() => setTab('mini')}
          />
        ) : null}
      </main>

      {toast ? (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
          style={{background: '#066ac4'}}
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
