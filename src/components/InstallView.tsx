import {useState} from 'react';
import {CheckCircle2, Clock, Copy, Download, ShieldCheck} from 'lucide-react';
import type {OrderRecord} from '../types';
import {formatCountdown} from '../types';

interface InstallViewProps {
  order: OrderRecord | null;
  now: number;
  logoSrc: string;
  onComplete: (orderId: number) => void;
  onBackToStore: () => void;
}

export function InstallView({
  order,
  now,
  logoSrc,
  onComplete,
  onBackToStore,
}: InstallViewProps) {
  const [step, setStep] = useState<'ready' | 'transferring' | 'done'>(
    order?.completedAt ? 'done' : 'ready',
  );
  const [copied, setCopied] = useState(false);

  if (!order) {
    return (
      <div className="mx-auto max-w-md pt-8">
        <div className="rp-card space-y-4 rounded-3xl p-7 text-center">
          <img src={logoSrc} alt="Reppio" className="rp-logo mx-auto h-14 w-14" />
          <h1 className="text-xl font-bold">Одноразовая установка OTA</h1>
          <p className="text-sm leading-relaxed" style={{color: 'var(--rp-soft)'}}>
            Выберите приложение в каталоге и оформите покупку, чтобы получить одноразовую ссылку для iOS (`itms-services://`).
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="rp-btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            Перейти в каталог
          </button>
        </div>
      </div>
    );
  }

  const secondsLeft = Math.max(0, order.expires - now);
  const manifestUrl = `https://ipa.abdm.dpdns.org/ota/once/${order.installToken}/manifest.plist`;
  const itmsUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key><string>software-package</string>
          <key>url</key><string>https://ipa.abdm.dpdns.org/ota/once/${order.installToken.slice(0, 14)}…/app.ipa</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key><string>${order.bundle}</string>
        <key>bundle-version</key><string>${order.version}</string>
        <key>kind</key><string>software</string>
        <key>title</key><string>${order.title}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>`;

  const handleInstall = () => {
    setStep('transferring');
    window.setTimeout(() => {
      setStep('done');
      onComplete(order.id);
    }, 1100);
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(itmsUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rp-card space-y-5 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {order.icon ? (
              <img
                src={`/catalog/icons/${order.icon}`}
                alt=""
                className="h-14 w-14 rounded-[15px] border object-cover"
                style={{borderColor: 'var(--rp-line)'}}
              />
            ) : (
              <img src={logoSrc} alt="Reppio" className="rp-logo h-14 w-14" />
            )}
            <div>
              <h1 className="text-lg font-bold">{order.title}</h1>
              <p className="text-xs" style={{color: 'var(--rp-soft)'}}>
                {order.bundle} · v{order.version} · Заказ №{order.id}
              </p>
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums"
            style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
          >
            <Clock className="h-3.5 w-3.5" />
            {step === 'done' ? 'Передача завершена' : formatCountdown(secondsLeft)}
          </span>
        </div>

        <div
          className="flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed"
          style={{background: 'var(--rp-price)', borderColor: 'var(--rp-outline)', color: 'var(--rp-light)'}}
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{color: 'var(--rp-accent)'}} />
          <span>
            Ссылка одноразовая: после запроса `manifest.plist` токен отзывается, а после полной отдачи диапазонов IPA заказ закрывается в одной транзакции SQLite.
          </span>
        </div>

        {step === 'done' || order.completedAt ? (
          <div
            className="flex items-center gap-3 rounded-2xl border p-4 text-sm font-semibold"
            style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)', color: 'var(--rp-incoming)'}}
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            IPA полностью передан. Заказ закрыт и все временные токены отозваны.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleInstall}
              disabled={step === 'transferring'}
              className="rp-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold cursor-pointer disabled:opacity-70"
            >
              <Download className="h-4 w-4" />
              {step === 'transferring' ? 'Отправляем manifest.plist…' : 'Установить на iPhone / iPad'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold cursor-pointer"
              style={{background: 'var(--rp-chip)', borderColor: 'var(--rp-line)', color: 'var(--rp-text)'}}
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? 'Скопировано' : 'URI'}
            </button>
          </div>
        )}
      </div>

      {/* Live Manifest XML Preview */}
      <div className="rp-card overflow-hidden rounded-2xl">
        <div
          className="flex items-center justify-between border-b px-4 py-2.5 text-xs font-semibold"
          style={{borderColor: 'var(--rp-line)', color: 'var(--rp-soft)'}}
        >
          <span>manifest.plist (генерируется ядром internal/delivery)</span>
          <span>application/xml</span>
        </div>
        <pre
          className="rp-code-scroll overflow-x-auto p-4 text-[12px] leading-relaxed font-mono"
          style={{background: 'var(--rp-field)', color: 'var(--rp-light)'}}
        >
          {manifestXml}
        </pre>
      </div>
    </div>
  );
}
