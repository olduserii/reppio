import {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileCode2,
  Folder,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {AuditResponse, RepoEntry, RepoFileResponse, RepoTreeResponse} from '../types';
import {formatBytes} from '../types';

export function ArchitectureView() {
  const [tree, setTree] = useState<RepoTreeResponse | null>(null);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [selectedPath, setSelectedPath] = useState('cmd/reppio/main.go');
  const [file, setFile] = useState<RepoFileResponse | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    fetch('/api/repo/tree')
      .then((r) => r.json())
      .then((data: RepoTreeResponse) => setTree(data))
      .catch(() => {});
    fetch('/api/audit')
      .then((r) => r.json())
      .then((data: AuditResponse) => setAudit(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    setLoadingFile(true);
    fetch(`/api/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data: RepoFileResponse) => setFile(data))
      .catch(() => setFile(null))
      .finally(() => setLoadingFile(false));
  }, [selectedPath]);

  const filesOnly = useMemo(
    () => (tree?.entries || []).filter((e: RepoEntry) => e.type === 'file'),
    [tree],
  );

  return (
    <div className="mx-auto max-w-[1180px] space-y-5">
      {/* Unified Rebrand Audit Banner */}
      <section className="rp-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-start gap-3.5">
          <div
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
            style={{background: 'var(--rp-tint)', color: 'var(--rp-incoming)'}}
          >
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold">
              Полный ребрендинг под Reppio · Единый бинарник Go
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed" style={{color: 'var(--rp-soft)'}}>
              {audit
                ? `Проверено ${audit.scannedFiles} текстовых файлов репозитория reppio/: ${audit.findingsCount} устаревших упоминаний и ссылок на GitHub, единый порт ${audit.targetPort}, Python удалён.`
                : 'Выполняется автоматическая проверка репозитория reppio/…'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {audit?.clean ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5"
              style={{background: 'var(--rp-field)', color: 'var(--rp-incoming)', border: '1px solid var(--rp-line)'}}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              0 упоминаний и ссылок GitHub
            </span>
          ) : null}
          {tree ? (
            <span
              className="rounded-xl px-3 py-1.5 tabular-nums"
              style={{background: 'var(--rp-tint)', color: 'var(--rp-accent)'}}
            >
              {tree.goFiles} Go · {tree.webFiles} Web · {tree.fileCount} файлов
            </span>
          ) : null}
        </div>
      </section>

      {/* Architecture Before -> After & Diagram */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rp-card space-y-3 rounded-2xl p-5">
          <h2 className="text-sm font-bold">Миграция архитектуры</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div
              className="rounded-xl border p-3.5 text-xs leading-relaxed"
              style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)'}}
            >
              <div className="font-bold" style={{color: 'var(--rp-outgoing)'}}>
                Было · 2 сервиса
              </div>
              <ul className="mt-2 space-y-1" style={{color: 'var(--rp-soft)'}}>
                <li>• Отдельный бинарник ядра (:18761)</li>
                <li>• Python + waitress портал (:18762)</li>
                <li>• forward_auth между портами</li>
                <li>• Отдельный sync.py таймер</li>
              </ul>
            </div>
            <ArrowRight className="mx-auto hidden h-5 w-5 sm:block" style={{color: 'var(--rp-accent)'}} />
            <div
              className="rounded-xl border p-3.5 text-xs leading-relaxed"
              style={{borderColor: 'var(--rp-outline)', background: 'var(--rp-price)'}}
            >
              <div className="font-bold" style={{color: 'var(--rp-incoming)'}}>
                Стало · 1 бинарник Reppio
              </div>
              <ul className="mt-2 space-y-1" style={{color: 'var(--rp-light)'}}>
                <li>• Единый Go-процесс (:18760)</li>
                <li>• Без зависимости от Python</li>
                <li>• Прямые вызовы пакетов internal/*</li>
                <li>• Единая SQLite (WAL, 24 таблицы)</li>
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs" style={{color: 'var(--rp-soft)'}}>
            <span className="inline-flex items-center gap-1">
              <Terminal className="h-3.5 w-3.5" />
              Caddy → 127.0.0.1:18760
            </span>
            <span className="inline-flex items-center gap-1">
              <Database className="h-3.5 w-3.5" />
              reppio.sqlite (WAL + foreign_keys)
            </span>
          </div>
        </section>

        {/* Target Architecture Flow Matching Diagram */}
        <section className="rp-card rounded-2xl p-5">
          <h2 className="text-sm font-bold">Целевая схема Reppio — Go</h2>
          <pre
            className="rp-code-scroll mt-3 overflow-x-auto rounded-xl border p-4 font-mono text-[12px] leading-snug"
            style={{
              background: 'var(--rp-field)',
              borderColor: 'var(--rp-line)',
              color: 'var(--rp-accent)',
            }}
          >{`          Telegram
             │
             ▼
        Reppio — Go
   ┌─────────┼─────────┐
   ▼         ▼         ▼
Магазин   Telegram   Админка
├─ Каталог ├─ Бот    ├─ Пользователи
├─ Заказы  ├─ Stars  ├─ Статистика
├─ Баланс  └─ Профили└─ Настройки
├─ Ядро Go
└─ Выдача IPA
      │
      ▼
    SQLite`}</pre>
        </section>
      </div>

      {/* Interactive File Explorer over Real /reppio Directory */}
      <section className="rp-card overflow-hidden rounded-2xl">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
          style={{borderColor: 'var(--rp-line)'}}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Folder className="h-4 w-4" style={{color: 'var(--rp-accent)'}} />
            Репозиторий reppio/
          </div>
          {file ? (
            <span className="font-mono text-xs" style={{color: 'var(--rp-soft)'}}>
              {file.path} · {formatBytes(file.size)}
              {file.lines ? ` · ${file.lines} строк` : ''}
            </span>
          ) : null}
        </div>

        <div className="grid min-h-[460px] lg:grid-cols-[290px_1fr]">
          {/* Sidebar File Tree */}
          <div
            className="rp-code-scroll max-h-[560px] overflow-y-auto border-b p-2 lg:border-r lg:border-b-0"
            style={{borderColor: 'var(--rp-line)', background: 'var(--rp-field)'}}
          >
            {filesOnly.map((entry) => {
              const active = entry.path === selectedPath;
              return (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => setSelectedPath(entry.path)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-[12px] transition cursor-pointer"
                  style={
                    active
                      ? {background: 'var(--rp-tint)', color: 'var(--rp-accent)'}
                      : {color: 'var(--rp-light)'}
                  }
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{entry.path}</span>
                </button>
              );
            })}
          </div>

          {/* Source Viewer */}
          <div className="min-w-0" style={{background: 'var(--rp-card)'}}>
            {loadingFile ? (
              <div className="p-8 text-xs" style={{color: 'var(--rp-soft)'}}>
                Загрузка файла…
              </div>
            ) : file?.binary ? (
              <div className="p-8 text-sm" style={{color: 'var(--rp-soft)'}}>
                Бинарный ресурс ({formatBytes(file.size)}): <span className="font-mono">{file.path}</span>
              </div>
            ) : (
              <pre
                className="rp-code-scroll max-h-[560px] overflow-auto p-4 font-mono text-[12px] leading-relaxed"
                style={{color: 'var(--rp-light)'}}
              >
                {file?.content || 'Выберите файл в дереве слева.'}
              </pre>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
