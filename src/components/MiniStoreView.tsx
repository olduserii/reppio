import {useMemo, useState} from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {CatalogApp, OrderRecord} from '../types';
import {formatBytes, formatCountdown, formatDate} from '../types';

interface MiniStoreViewProps {
  apps: CatalogApp[];
  release: string;
  prices: Record<string, number>;
  defaultPrice: number;
  salesOpen: boolean;
  balance: number;
  orders: OrderRecord[];
  now: number;
  logoSrc: string;
  onTopUp: (amount: number) => void;
  onPurchase: (app: CatalogApp, price: number) => void;
  onOpenInstall: (order: OrderRecord) => void;
}

export function MiniStoreView({
  apps,
  release,
  prices,
  defaultPrice,
  salesOpen,
  balance,
  orders,
  now,
  logoSrc,
  onTopUp,
  onPurchase,
  onOpenInstall,
}: MiniStoreViewProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'purchases'>('catalog');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [selectedApp, setSelectedApp] = useState<CatalogApp | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const app of apps) {
      for (const raw of app.category.split(',')) {
        const clean = raw.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [apps]);

  const activeOrderByApp = useMemo(() => {
    const map = new Map<string, OrderRecord>();
    for (const ord of orders) {
      if (!ord.refunded && !ord.completedAt && ord.expires > now) {
        map.set(ord.appId, ord);
      }
    }
    return map;
  }, [orders, now]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (topic && !app.category.split(',').map((t) => t.trim()).includes(topic)) {
        return false;
      }
      if (!q) return true;
      return `${app.name} ${app.alias} ${app.category} ${app.bundle}`.toLowerCase().includes(q);
    });
  }, [apps, query, topic]);

  const priceOf = (id: string) => (prices[id] !== undefined ? prices[id] : defaultPrice);

  return (
    <div className="mx-auto max-w-[780px] space-y-4">
      {/* Authentic Reppio Mini App Hero Banner */}
      <section className="rp-hero relative overflow-hidden rounded-[22px] p-5 sm:p-6">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <img src={logoSrc} alt="Reppio" className="rp-logo h-9 w-9" />
              <span className="text-[22px] font-bold tracking-tight text-white">Reppio</span>
            </div>
            <p className="max-w-md text-sm leading-relaxed" style={{color: 'var(--rp-hero-sub)'}}>
              Каталог IPA для iPhone и iPad. Одна покупка открывает одноразовую установку на 60 минут.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium" style={{color: 'var(--rp-hero-sub)'}}>
              <span className="inline-flex items-center gap-1">
                <Package className="h-3.5 w-3.5" />
                {apps.length} приложений
              </span>
              <span>Релиз {release || '—'}</span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Единое ядро Go
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWalletOpen(true)}
            className="flex shrink-0 items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition hover:brightness-105 cursor-pointer"
            style={{
              background: 'var(--rp-card)',
              borderColor: 'var(--rp-line)',
              color: 'var(--rp-text)',
            }}
          >
            <div>
              <div className="text-[11px] font-medium" style={{color: 'var(--rp-soft)'}}>
                Баланс Stars
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-lg font-bold tabular-nums">
                <span style={{color: 'var(--rp-star)'}}>★</span>
                {balance}
              </div>
            </div>
            <span
              className="grid h-8 w-8 place-items-center rounded-xl text-lg font-semibold"
              style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
            >
              +
            </span>
          </button>
        </div>
      </section>

      {/* Segmented Mini App Tabs */}
      <div
        className="grid grid-cols-2 rounded-2xl p-1"
        style={{background: 'var(--rp-raised)'}}
      >
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className="flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
          style={
            subTab === 'catalog'
              ? {background: 'var(--rp-selected)', color: 'var(--rp-text)'}
              : {color: 'var(--rp-soft)'}
          }
        >
          <span>Каталог</span>
          <span
            className="text-xs tabular-nums"
            style={{color: subTab === 'catalog' ? 'var(--rp-accent)' : 'var(--rp-soft)'}}
          >
            {apps.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('purchases')}
          className="flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
          style={
            subTab === 'purchases'
              ? {background: 'var(--rp-selected)', color: 'var(--rp-text)'}
              : {color: 'var(--rp-soft)'}
          }
        >
          <span>Мои покупки</span>
          <span
            className="text-xs tabular-nums"
            style={{color: subTab === 'purchases' ? 'var(--rp-accent)' : 'var(--rp-soft)'}}
          >
            {orders.filter((o) => !o.refunded).length}
          </span>
        </button>
      </div>

      {subTab === 'catalog' ? (
        <div className="space-y-3">
          {/* Search Input */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
              style={{color: 'var(--rp-soft)'}}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Найти приложение, категорию или Bundle ID…"
              className="w-full rounded-xl border py-2.5 pr-4 pl-10 text-sm outline-none transition focus:ring-2"
              style={{
                background: 'var(--rp-field)',
                borderColor: 'var(--rp-line)',
                color: 'var(--rp-text)',
              }}
            />
          </div>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTopic('')}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer"
              style={
                topic === ''
                  ? {background: '#006bc6', borderColor: '#0676d4', color: '#fff'}
                  : {background: 'var(--rp-card)', borderColor: 'var(--rp-line)', color: 'var(--rp-light)'}
              }
            >
              Все
            </button>
            {topics.map((item) => {
              const active = topic === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTopic(active ? '' : item)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer"
                  style={
                    active
                      ? {background: '#006bc6', borderColor: '#0676d4', color: '#fff'}
                      : {background: 'var(--rp-card)', borderColor: 'var(--rp-line)', color: 'var(--rp-light)'}
                  }
                >
                  {item}
                </button>
              );
            })}
          </div>

          {/* App List */}
          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="rp-card rounded-2xl p-8 text-center">
                <p className="text-sm font-medium">Ничего не найдено</p>
                <p className="mt-1 text-xs" style={{color: 'var(--rp-soft)'}}>
                  Попробуйте изменить запрос или выбрать другую категорию.
                </p>
              </div>
            ) : (
              filtered.map((app) => {
                const activeOrder = activeOrderByApp.get(app.id);
                const price = priceOf(app.id);
                return (
                  <article
                    key={app.id}
                    className="rp-card flex items-center gap-3.5 rounded-2xl p-3 transition hover:brightness-[1.03]"
                  >
                    {app.icon ? (
                      <img
                        src={`/catalog/icons/${app.icon}`}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-[13px] object-cover border"
                        style={{borderColor: 'var(--rp-line)'}}
                      />
                    ) : (
                      <div
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-[13px] text-base font-bold"
                        style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
                      >
                        {app.name.slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[14px] font-semibold">{app.name}</h3>
                      <div
                        className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]"
                        style={{color: 'var(--rp-soft)'}}
                      >
                        <span>v{app.version}</span>
                        <span>· {formatBytes(app.size)}</span>
                        {app.ios ? <span>· iOS {app.ios}+</span> : null}
                      </div>
                      {app.category ? (
                        <div className="mt-0.5 truncate text-[11px]" style={{color: 'var(--rp-soft)'}}>
                          {app.category}
                        </div>
                      ) : null}
                    </div>

                    {activeOrder ? (
                      <button
                        type="button"
                        onClick={() => onOpenInstall(activeOrder)}
                        className="rp-btn-primary shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
                      >
                        Установить
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!salesOpen || price <= 0}
                        onClick={() => setSelectedApp(app)}
                        className="shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold tabular-nums transition disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                        style={{
                          background: 'var(--rp-price)',
                          color: 'var(--rp-price-ink)',
                          borderColor: 'var(--rp-outline)',
                        }}
                      >
                        {price > 0 ? (
                          <>
                            {price} <span style={{color: 'var(--rp-star)'}}>★</span>
                          </>
                        ) : (
                          'Скоро'
                        )}
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.length === 0 ? (
            <div className="rp-card rounded-2xl p-8 text-center">
              <Smartphone className="mx-auto mb-2 h-7 w-7" style={{color: 'var(--rp-soft)'}} />
              <p className="text-sm font-medium">Покупок пока нет</p>
              <p className="mt-1 text-xs" style={{color: 'var(--rp-soft)'}}>
                Выберите приложение в каталоге, чтобы оформить одноразовую установку.
              </p>
            </div>
          ) : (
            orders.map((ord) => {
              const expired = ord.expires <= now;
              const statusLabel = ord.refunded
                ? 'Возврат'
                : ord.completedAt
                  ? 'Выдано'
                  : expired
                    ? 'Истекло'
                    : `Активно · ${formatCountdown(ord.expires - now)}`;
              const isActive = !ord.refunded && !ord.completedAt && !expired;
              return (
                <div
                  key={ord.id}
                  className="rp-card flex items-center gap-3.5 rounded-2xl p-3.5"
                >
                  {ord.icon ? (
                    <img
                      src={`/catalog/icons/${ord.icon}`}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-[12px] border object-cover"
                      style={{borderColor: 'var(--rp-line)'}}
                    />
                  ) : (
                    <div
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px]"
                      style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
                    >
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{ord.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs" style={{color: 'var(--rp-soft)'}}>
                      <span>Заказ №{ord.id}</span>
                      <span>· {formatDate(ord.created)}</span>
                      <span
                        className="inline-flex items-center gap-1 font-medium"
                        style={{
                          color: ord.refunded
                            ? 'var(--rp-outgoing)'
                            : ord.completedAt
                              ? 'var(--rp-incoming)'
                              : isActive
                                ? 'var(--rp-accent)'
                                : 'var(--rp-soft)',
                        }}
                      >
                        {ord.completedAt ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                  {isActive ? (
                    <button
                      type="button"
                      onClick={() => onOpenInstall(ord)}
                      className="rp-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Открыть
                    </button>
                  ) : (
                    <div className="shrink-0 text-xs font-semibold tabular-nums" style={{color: 'var(--rp-soft)'}}>
                      {ord.price} ★
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Purchase Confirmation Modal */}
      {selectedApp ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-3xl border p-5 shadow-2xl"
            style={{background: 'var(--rp-card)', borderColor: 'var(--rp-line)'}}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {selectedApp.icon ? (
                  <img
                    src={`/catalog/icons/${selectedApp.icon}`}
                    alt=""
                    className="h-13 w-13 rounded-[14px] border object-cover"
                    style={{borderColor: 'var(--rp-line)'}}
                  />
                ) : null}
                <div>
                  <h3 className="text-base font-bold leading-snug">{selectedApp.name}</h3>
                  <p className="text-xs" style={{color: 'var(--rp-soft)'}}>
                    Версия {selectedApp.version} · {formatBytes(selectedApp.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="grid h-8 w-8 place-items-center rounded-full cursor-pointer"
                style={{background: 'var(--rp-chip)', color: 'var(--rp-soft)'}}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rp-receipt mt-4 space-y-2 rounded-2xl p-4 text-sm">
              <div className="flex items-center justify-between">
                <span style={{color: 'var(--rp-soft)'}}>К списанию</span>
                <strong className="text-lg font-bold tabular-nums" style={{color: 'var(--rp-amount)'}}>
                  {priceOf(selectedApp.id)} <span style={{color: 'var(--rp-star)'}}>★</span>
                </strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span style={{color: 'var(--rp-soft)'}}>Текущий баланс</span>
                <span className="tabular-nums font-medium">{balance} ★</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span style={{color: 'var(--rp-soft)'}}>Окно установки</span>
                <span className="font-medium">60 минут · 1 полная передача</span>
              </div>
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
                style={{background: 'var(--rp-chip)', color: 'var(--rp-text)'}}
              >
                Отмена
              </button>
              {balance < priceOf(selectedApp.id) ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedApp(null);
                    setWalletOpen(true);
                  }}
                  className="rp-btn-primary flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  Пополнить Stars
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const price = priceOf(selectedApp.id);
                    onPurchase(selectedApp, price);
                    setSelectedApp(null);
                    setSubTab('purchases');
                  }}
                  className="rp-btn-primary flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  Купить за {priceOf(selectedApp.id)} ★
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Telegram Stars Top-Up Modal */}
      {walletOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-sm rounded-3xl border p-5 shadow-2xl"
            style={{background: 'var(--rp-card)', borderColor: 'var(--rp-line)'}}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5" style={{color: 'var(--rp-star)'}} />
                <h3 className="text-base font-bold">Пополнение Telegram Stars</h3>
              </div>
              <button
                type="button"
                onClick={() => setWalletOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full cursor-pointer"
                style={{background: 'var(--rp-chip)', color: 'var(--rp-soft)'}}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed" style={{color: 'var(--rp-soft)'}}>
              Средства зачисляются в журнал баланса (currency: XTR) и доступны для оплаты любых приложений в каталоге Reppio.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[150, 300, 500, 1000].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => {
                    onTopUp(amount);
                    setWalletOpen(false);
                  }}
                  className="rounded-xl border px-3 py-3 text-sm font-bold tabular-nums transition hover:brightness-105 cursor-pointer"
                  style={{
                    background: 'var(--rp-price)',
                    borderColor: 'var(--rp-outline)',
                    color: 'var(--rp-price-ink)',
                  }}
                >
                  +{amount} <span style={{color: 'var(--rp-star)'}}>★</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
