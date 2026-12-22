(() => {
  const dict = {
    ru: {
      headline: 'Нужные приложения здесь',
      subtitle: 'Даже те, которых нет в App Store и ваших «Покупках» — устанавливайте на iPhone и iPad без кабеля.',
      cardTitle: 'Вход в Apple Account',
      cardHint: 'Используется только для подключения к Apple.',
      emailLabel: 'Email или номер телефона',
      passwordLabel: 'Пароль',
      codeLabel: 'Код подтверждения 2FA',
      rememberLabel: 'Запомнить меня',
      submit: 'Войти',
      verify: 'Подтвердить код',
      signingIn: 'Выполняем вход…',
      back: '← К покупке',
      lang: 'RU',
      fallbackErr: 'Не удалось выполнить вход. Проверьте данные и повторите попытку.',
    },
    en: {
      headline: 'The apps you need are here',
      subtitle: 'Even apps missing from the App Store and your "purchases" — install them on iPhone/iPad without a cable.',
      cardTitle: 'Sign in to Apple Account',
      cardHint: 'Used only to connect with Apple.',
      emailLabel: 'Email or phone number',
      passwordLabel: 'Password',
      codeLabel: '2FA verification code',
      rememberLabel: 'Remember me',
      submit: 'Sign in',
      verify: 'Verify code',
      signingIn: 'Signing in…',
      back: '← Back to order',
      lang: 'EN',
      fallbackErr: 'Sign in failed. Please check your credentials and try again.',
    },
  };

  let lang = localStorage.getItem('reppio-lang') === 'en' ? 'en' : 'ru';
  let needCode = false;
  let csrf = '';

  const el = (id) => document.getElementById(id);

  function renderText() {
    const t = dict[lang];
    document.documentElement.lang = lang;
    el('headline').textContent = t.headline;
    el('subtitle').textContent = t.subtitle;
    el('cardTitle').textContent = t.cardTitle;
    el('cardHint').textContent = t.cardHint;
    el('emailLabel').innerHTML = `${t.emailLabel} <em>*</em>`;
    el('passwordLabel').innerHTML = `${t.passwordLabel} <em>*</em>`;
    el('codeLabel').innerHTML = `${t.codeLabel} <em>*</em>`;
    el('rememberLabel').textContent = t.rememberLabel;
    el('submitBtn').textContent = needCode ? t.verify : t.submit;
    el('backLink').textContent = t.back;
    el('langToggle').textContent = t.lang;
  }

  async function loadState() {
    try {
      const r = await fetch('/api/state', {credentials: 'same-origin'});
      if (r.ok) {
        const s = await r.json();
        csrf = s.csrf || '';
        if (s.account) {
          location.replace('/gate/mini?back');
        }
      }
    } catch {
      // Ignore network hiccup on initial state probe
    }
  }

  el('langToggle').addEventListener('click', () => {
    lang = lang === 'ru' ? 'en' : 'ru';
    localStorage.setItem('reppio-lang', lang);
    renderText();
  });

  el('togglePass').addEventListener('click', () => {
    const input = el('passwordInput');
    input.type = input.type === 'password' ? 'text' : 'password';
  });

  el('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = el('errorBox');
    const btn = el('submitBtn');
    const t = dict[lang];
    errBox.hidden = true;
    btn.disabled = true;
    btn.textContent = t.signingIn;

    try {
      const headers = {'Content-Type': 'application/json'};
      if (csrf) headers['X-CSRF-Token'] = csrf;
      const res = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          email: el('emailInput').value.trim(),
          password: el('passwordInput').value,
          code: needCode ? el('codeInput').value.trim() : '',
          remember: el('rememberInput').checked,
        }),
      });
      if (res.ok) {
        location.replace('/gate/mini?back');
        return;
      }
      const data = await res.json().catch(() => ({}));
      const code = String(data.code || data.error || '').toLowerCase();
      if (res.status === 401 && (code.includes('verification') || code.includes('2fa') || code.includes('code'))) {
        needCode = true;
        el('codeWrap').hidden = false;
        el('codeInput').focus();
      }
      errBox.textContent = data.message || data.error || t.fallbackErr;
      errBox.hidden = false;
    } catch {
      errBox.textContent = t.fallbackErr;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = needCode ? t.verify : t.submit;
    }
  });

  renderText();
  loadState();
})();
