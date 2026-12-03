'use client';

import { Phone, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { submitSiteComplaint } from '@/lib/api';

export function HomeComplaintSection() {
  const t = useTranslations('web.home.complaint');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit() {
    setError('');
    const name = fullName.trim();
    const phoneVal = phone.trim();
    const msg = message.trim();
    if (name.length < 2 || phoneVal.replace(/\D/g, '').length < 9 || msg.length < 10) {
      setError(t('validation'));
      return;
    }
    setBusy(true);
    try {
      await submitSiteComplaint({
        fullName: name,
        phone: phoneVal,
        email: email.trim() || undefined,
        message: msg,
      });
      setSent(true);
      setFullName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('submitFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('title')}</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">{t('subtitle')}</p>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Phone className="h-3.5 w-3.5 text-hill" aria-hidden />
            {t('callYou')}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          {sent ? (
            <p className="rounded-xl border border-border bg-brand-soft px-4 py-4 text-sm font-medium text-foreground">
              {t('success')}
            </p>
          ) : (
            <ComplaintForm busy={busy} error={error} onSubmit={() => void onSubmit()} submitLabel={t('submit')}>
              <Field label={t('name')} value={fullName} onChange={setFullName} placeholder={t('namePlaceholder')} />
              <Field label={t('phone')} value={phone} onChange={setPhone} type="tel" placeholder="078 000 0000" />
              <Field
                label={t('emailOptional')}
                value={email}
                onChange={setEmail}
                type="email"
                placeholder="you@email.com"
              />
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('message')}
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t('messagePlaceholder')}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                />
              </div>
            </ComplaintForm>
          )}
        </div>
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
      />
    </div>
  );
}

function ComplaintForm({
  children,
  onSubmit,
  busy,
  error,
  submitLabel,
}: {
  children: ReactNode;
  onSubmit: () => void;
  busy: boolean;
  error: string;
  submitLabel: string;
}) {
  return (
    <div className="space-y-4">
      {children}
      {error ? <p className="text-sm font-medium text-red-700">{error}</p> : null}
      <button
        type="button"
        onClick={onSubmit}
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-bright disabled:opacity-60"
      >
        <Send className="h-4 w-4" aria-hidden />
        {busy ? '…' : submitLabel}
      </button>
    </div>
  );
}