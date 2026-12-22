import {useState} from 'react';
import {ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Moon, Sun} from 'lucide-react';
import type {ThemeMode} from '../types';

interface LoginViewProps {
  theme: ThemeMode;
  logoSrc: string;
  onToggleTheme: () => void;
  onBackToPurchase: () => void;
}

const COPY = {
  ru: {
    headline: 'Нужные приложения здесь',
    subtitle:
      'Даже те, которых нет в App Store и ваших «Покупках» — устанавливайте на iPhone и iPad без кабеля.',
    cardTitle: 'Вход в Apple Account',
    cardHint: 'Используется только для подключения к Apple.',
    email: 'Email или номер телефона',
    password: 'Пароль',
    code: 'Код подтверждения 2FA',
    remember: 'Запомнить меня',
    submit: 'Войти',
    verify: 'Подтвердить код',
    back: 'К покупке',
    success: 'Вход выполнен — сессия привязана к Reppio.',
  },
  en: {
    headline: 'The apps you need are here',
    subtitle:
      'Even apps missing from the App Store and your "purchases" — install them on iPhone/iPad without a cable.',
    cardTitle: 'Sign in to Apple Account',
    cardHint: 'Used only to connect with Apple.',
    email: 'Email or phone number',
    password: 'Password',
    code: '2FA verification code',
    remember: 'Remember me',
    submit: 'Sign in',
    verify: 'Verify code',
    back: 'Back to order',
    success: 'Signed in — session is linked to Reppio.',
  },
};

export function LoginView({
  theme,
  logoSrc,
  onToggleTheme,
  onBackToPurchase,
}: LoginViewProps) {
  const [lang, setLang] = useState<'ru' | 'en'>('ru');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [step, setStep] = useState<'credentials' | '2fa' | 'done'>('credentials');

  const t = COPY[lang];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (step === 'credentials') {
      setStep('2fa');
    } else if (step === '2fa') {
      setStep('done');
    }
  };

  return (
    <div className="mx-auto flex max-w-[440px] flex-col gap-5 py-2">
      {/* Rebranded Top Bar (replaces old logo/name) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <img src={logoSrc} alt="Reppio" className="rp-logo h-9 w-9" />
          <span className="text-[21px] font-bold tracking-tight">Reppio</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'ru' ? 'en' : 'ru'))}
            className="h-9 min-w-[44px] rounded-xl border px-3 text-xs font-bold transition cursor-pointer"
            style={{
              background: 'var(--rp-card)',
              borderColor: 'var(--rp-line)',
              color: 'var(--rp-text)',
            }}
          >
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Сменить тему"
            className="grid h-9 w-9 place-items-center rounded-xl border transition cursor-pointer"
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

      {/* Headline */}
      <div className="space-y-2">
        <h1 className="text-[28px] leading-[1.12] font-bold tracking-tight">{t.headline}</h1>
        <p className="text-sm leading-relaxed" style={{color: 'var(--rp-soft)'}}>
          {t.subtitle}
        </p>
      </div>

      {/* Sign in to Apple Account Card */}
      <section className="rp-card rounded-[22px] p-5">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border"
            style={{
              background: 'var(--rp-tint)',
              borderColor: 'var(--rp-outline)',
              color: 'var(--rp-accent)',
            }}
          >
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-[19px] font-bold tracking-tight">{t.cardTitle}</h2>
        </div>

        <p className="mt-3 mb-4 text-xs" style={{color: 'var(--rp-soft)'}}>
          {t.cardHint}
        </p>

        {step === 'done' ? (
          <div
            className="flex items-center gap-2.5 rounded-2xl border p-4 text-sm font-semibold"
            style={{
              background: 'var(--rp-field)',
              borderColor: 'var(--rp-line)',
              color: 'var(--rp-incoming)',
            }}
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>{t.success}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-semibold">
              <span>
                {t.email} <span className="text-rose-400">*</span>
              </span>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border px-3.5 py-3 text-sm font-normal outline-none focus:ring-2"
                style={{
                  background: 'var(--rp-field)',
                  borderColor: 'var(--rp-line)',
                  color: 'var(--rp-text)',
                }}
              />
            </label>

            <label className="block space-y-1.5 text-sm font-semibold">
              <span>
                {t.password} <span className="text-rose-400">*</span>
              </span>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border py-3 pr-11 pl-3.5 text-sm font-normal outline-none focus:ring-2"
                  style={{
                    background: 'var(--rp-field)',
                    borderColor: 'var(--rp-line)',
                    color: 'var(--rp-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Показать пароль"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1.5 cursor-pointer"
                  style={{color: 'var(--rp-soft)'}}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {step === '2fa' ? (
              <label className="block space-y-1.5 text-sm font-semibold">
                <span>
                  {t.code} <span className="text-rose-400">*</span>
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  required
                  className="w-full rounded-xl border px-3.5 py-3 text-center font-mono text-base tracking-[0.28em] outline-none"
                  style={{
                    background: 'var(--rp-field)',
                    borderColor: 'var(--rp-outline)',
                    color: 'var(--rp-text)',
                  }}
                />
              </label>
            ) : null}

            <label className="inline-flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4.5 w-4.5 accent-[#077acd]"
              />
              <span>{t.remember}</span>
            </label>

            <button
              type="submit"
              className="rp-btn-primary w-full rounded-2xl px-4 py-3 text-sm font-semibold transition cursor-pointer"
            >
              {step === '2fa' ? t.verify : t.submit}
            </button>
          </form>
        )}
      </section>

      {/* Clean Reppio footer */}
      <div className="text-center text-xs" style={{color: 'var(--rp-soft)'}}>
        Reppio
      </div>

      <button
        type="button"
        onClick={onBackToPurchase}
        className="inline-flex w-fit items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition cursor-pointer"
        style={{
          background: 'var(--rp-tint)',
          borderColor: 'var(--rp-outline)',
          color: 'var(--rp-accent)',
        }}
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{t.back}</span>
      </button>
    </div>
  );
}
