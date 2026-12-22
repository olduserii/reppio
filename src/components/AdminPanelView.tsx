import {useState} from 'react';
import {RotateCcw, Settings2, ShoppingBag, Users, Wallet} from 'lucide-react';
import type {
  BotSettings,
  CatalogApp,
  LedgerRecord,
  MemberRecord,
  OrderRecord,
  SessionPolicy,
} from '../types';
import {formatDate} from '../types';

interface AdminPanelViewProps {
  apps: CatalogApp[];
  prices: Record<string, number>;
  members: MemberRecord[];
  orders: OrderRecord[];
  ledger: LedgerRecord[];
  settings: BotSettings;
  policy: SessionPolicy;
  onUpdatePrice: (appId: string, price: number) => void;
  onRefundOrder: (orderId: number) => void;
  onSaveSettings: (next: BotSettings) => void;
  onSavePolicy: (next: SessionPolicy) => void;
  onToggleMember: (uid: number) => void;
}

type PanelSection = 'orders' | 'users' | 'prices' | 'settings';

export function AdminPanelView({
  apps,
  prices,
  members,
  orders,
  ledger,
  settings,
  policy,
  onUpdatePrice,
  onRefundOrder,
  onSaveSettings,
  onSavePolicy,
  onToggleMember,
}: AdminPanelViewProps) {
  const [section, setSection] = useState<PanelSection>('orders');
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({});
  const [supportDraft, setSupportDraft] = useState(settings.support);
  const [defaultPriceDraft, setDefaultPriceDraft] = useState(String(settings.defaultPrice));
  const [policyN, setPolicyN] = useState(String(policy.n));
  const [policyUnit, setPolicyUnit] = useState<'months' | 'days'>(policy.unit);
  const [priceFilter, setPriceFilter] = useState('');

  const totalPaid = ledger
    .filter((entry) => entry.kind === 'topup')
    .reduce((sum, entry) => sum + entry.delta, 0);
  const activeOrders = orders.filter((o) => !o.refunded).length;
  const completedDownloads = orders.filter((o) => Boolean(o.completedAt)).length;

  const filteredApps = apps.filter((a) =>
    `${a.name} ${a.category}`.toLowerCase().includes(priceFilter.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-[1040px] space-y-5">
      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {label: 'Профили Telegram', value: String(members.length), icon: Users},
          {label: 'Оплачено Stars', value: `${totalPaid} ★`, icon: Wallet},
          {label: 'Покупки', value: String(activeOrders), icon: ShoppingBag},
          {label: 'Выдано IPA', value: String(completedDownloads), icon: RotateCcw},
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="rp-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{color: 'var(--rp-soft)'}}>
                  {metric.label}
                </span>
                <Icon className="h-4 w-4" style={{color: 'var(--rp-accent)'}} />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums">{metric.value}</div>
            </div>
          );
        })}
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['orders', 'Покупки и журнал'],
            ['users', 'Пользователи'],
            ['prices', 'Цены каталога'],
            ['settings', 'Настройки Reppio'],
          ] as Array<[PanelSection, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className="rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
            style={
              section === id
                ? {
                    background: 'var(--rp-tint)',
                    borderColor: 'var(--rp-outline)',
                    color: 'var(--rp-accent)',
                  }
                : {
                    background: 'var(--rp-card)',
                    borderColor: 'var(--rp-line)',
                    color: 'var(--rp-soft)',
                  }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'orders' ? (
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="rp-card rounded-2xl p-4 lg:col-span-3">
            <h2 className="text-sm font-bold">Покупки и выдачи</h2>
            <p className="mt-1 text-xs" style={{color: 'var(--rp-soft)'}}>
              Установка засчитывается после полной передачи IPA. Возврат мгновенно отзывает ссылки и возвращает ★.
            </p>
            <div className="mt-3 space-y-2">
              {orders.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{color: 'var(--rp-soft)'}}>
                  Заказов пока нет.
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                    style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)'}}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{ord.title}</div>
                      <div className="text-xs" style={{color: 'var(--rp-soft)'}}>
                        №{ord.id} · @{ord.handle} · {formatDate(ord.created)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold tabular-nums">{ord.price} ★</span>
                      {ord.refunded ? (
                        <span
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold"
                          style={{background: 'var(--rp-chip)', color: 'var(--rp-outgoing)'}}
                        >
                          Возвращён
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRefundOrder(ord.id)}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          style={{background: 'var(--rp-danger)', color: 'var(--rp-danger-ink)'}}
                        >
                          Вернуть ★
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rp-card rounded-2xl p-4 lg:col-span-2">
            <h2 className="text-sm font-bold">Журнал баланса</h2>
            <div className="mt-3 space-y-2">
              {ledger.slice(0, 12).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                  style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)'}}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{entry.note}</div>
                    <div style={{color: 'var(--rp-soft)'}}>
                      ID {entry.tg_id} · {formatDate(entry.stamp)}
                    </div>
                  </div>
                  <strong
                    className="shrink-0 tabular-nums"
                    style={{color: entry.delta >= 0 ? 'var(--rp-incoming)' : 'var(--rp-outgoing)'}}
                  >
                    {entry.delta > 0 ? `+${entry.delta}` : entry.delta} ★
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {section === 'users' ? (
        <div className="rp-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs" style={{borderColor: 'var(--rp-line)', color: 'var(--rp-soft)'}}>
                <tr>
                  <th className="px-4 py-3 font-medium">Профиль</th>
                  <th className="px-4 py-3 font-medium">Telegram ID</th>
                  <th className="px-4 py-3 font-medium">Устройства</th>
                  <th className="px-4 py-3 font-medium">Покупки</th>
                  <th className="px-4 py-3 font-medium">Баланс</th>
                  <th className="px-4 py-3 text-right font-medium">Доступ</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{borderColor: 'var(--rp-line)'}}>
                {members.map((m) => (
                  <tr key={m.uid}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{m.display}</div>
                      <div className="text-xs" style={{color: 'var(--rp-soft)'}}>@{m.handle}</div>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">{m.tg_id}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{m.devices}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {m.purchases} / {m.downloads} выдано
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{m.balance} ★</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleMember(m.uid)}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        style={
                          m.active
                            ? {background: 'var(--rp-danger)', color: 'var(--rp-danger-ink)'}
                            : {background: 'var(--rp-tint)', color: 'var(--rp-accent)'}
                        }
                      >
                        {m.active ? 'Заблокировать' : 'Разблокировать'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {section === 'prices' ? (
        <div className="rp-card space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Цены каталога (синхронно с Магазином)</h2>
              <p className="text-xs" style={{color: 'var(--rp-soft)'}}>
                Базовая цена по умолчанию: {settings.defaultPrice} ★
              </p>
            </div>
            <input
              type="search"
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value)}
              placeholder="Фильтр приложений…"
              className="rounded-xl border px-3 py-1.5 text-xs outline-none"
              style={{background: 'var(--rp-field)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {filteredApps.slice(0, 24).map((app) => {
              const current = prices[app.id] !== undefined ? prices[app.id] : settings.defaultPrice;
              const draftVal = priceDraft[app.id] ?? String(current);
              return (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-2 rounded-xl border p-2.5"
                  style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)'}}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {app.icon ? (
                      <img src={`/catalog/icons/${app.icon}`} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                    ) : null}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{app.name}</div>
                      <div className="truncate text-[11px]" style={{color: 'var(--rp-soft)'}}>
                        v{app.version}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={draftVal}
                      onChange={(e) => setPriceDraft((prev) => ({...prev, [app.id]: e.target.value}))}
                      className="w-16 rounded-lg border px-2 py-1 text-right text-xs tabular-nums outline-none"
                      style={{background: 'var(--rp-card)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = Math.max(0, Math.min(10000, Number(draftVal) || 0));
                        onUpdatePrice(app.id, parsed);
                      }}
                      className="rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                      style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
                    >
                      OK
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {section === 'settings' ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rp-card space-y-3 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4" style={{color: 'var(--rp-accent)'}} />
              <h2 className="text-sm font-bold">Telegram-бот и продажи</h2>
            </div>
            <label className="block space-y-1 text-xs">
              <span style={{color: 'var(--rp-soft)'}}>Telegram @username поддержки</span>
              <input
                value={supportDraft}
                onChange={(e) => setSupportDraft(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                style={{background: 'var(--rp-field)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span style={{color: 'var(--rp-soft)'}}>Базовая цена (Stars)</span>
              <input
                type="number"
                min={0}
                max={10000}
                value={defaultPriceDraft}
                onChange={(e) => setDefaultPriceDraft(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-sm tabular-nums outline-none"
                style={{background: 'var(--rp-field)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
              />
            </label>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() =>
                  onSaveSettings({
                    ...settings,
                    support: supportDraft.replace(/^@/, '').trim(),
                    defaultPrice: Math.max(0, Math.min(10000, Number(defaultPriceDraft) || 0)),
                  })
                }
                className="rp-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Сохранить настройки
              </button>
              <button
                type="button"
                onClick={() => onSaveSettings({...settings, sales: !settings.sales})}
                className="rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  background: settings.sales ? 'var(--rp-tint)' : 'var(--rp-chip)',
                  color: settings.sales ? 'var(--rp-accent)' : 'var(--rp-soft)',
                }}
              >
                {settings.sales ? 'Продажи открыты' : 'Пауза'}
              </button>
            </div>
          </div>

          <div className="rp-card space-y-3 rounded-2xl p-5">
            <h2 className="text-sm font-bold">Срок сеансов устройств</h2>
            <p className="text-xs leading-relaxed" style={{color: 'var(--rp-soft)'}}>
              Управляет временем жизни привязанной сессии Telegram Mini App (`session_policy` в SQLite).
            </p>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={policyUnit === 'months' ? 12 : 365}
                value={policyN}
                onChange={(e) => setPolicyN(e.target.value)}
                className="w-24 rounded-xl border px-3 py-2 text-sm tabular-nums outline-none"
                style={{background: 'var(--rp-field)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
              />
              <select
                value={policyUnit}
                onChange={(e) => setPolicyUnit(e.target.value as 'months' | 'days')}
                className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                style={{background: 'var(--rp-field)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
              >
                <option value="months">Месяцев (1–12)</option>
                <option value="days">Дней (1–365)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                const max = policyUnit === 'months' ? 12 : 365;
                const clamped = Math.max(1, Math.min(max, Number(policyN) || 1));
                setPolicyN(String(clamped));
                onSavePolicy({n: clamped, unit: policyUnit});
              }}
              className="rp-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Применить политику
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
