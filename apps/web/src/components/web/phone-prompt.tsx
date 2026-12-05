'use client';

import { useAuth } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { getMe, updateMe } from '@/lib/api';

function hasCallablePhone(value: string) {
  return value.replace(/\D/g, '').length >= 9;
}

export function PhonePrompt() {
  const t = useTranslations('web.auth');
  const { isSignedIn, getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isSignedIn) {
      setOpen(false);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timer = 0;

    async function check() {
      const token = await getToken();
      if (!token || cancelled) return;
      const me = await getMe(token).catch(() => null);
      if (cancelled) return;
      if (!me) {
        attempts += 1;
        if (attempts < 8) timer = window.setTimeout(() => void check(), 700);
        return;
      }
      setOpen(!me.phone?.trim());
    }

    void check();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [getToken, isSignedIn]);

  async function save() {
    if (!hasCallablePhone(phone)) {
      setError(t('phoneInvalid'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const token = await getToken();
      if (!token) throw new Error('Please sign in.');
      await updateMe(token, { phone: phone.trim() });
      setOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('phoneInvalid'));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <form
        className="w-full max-w-md rounded-2xl bg-card p-5 shadow-card"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 className="text-lg font-bold text-ink">{t('phoneTitle')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t('phoneBody')}</p>
        <label className="mt-4 block text-xs font-semibold text-muted-foreground" htmlFor="account-phone">
          {t('phoneLabel')}
        </label>
        <input
          id="account-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder={t('phonePlaceholder')}
          className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-brand/25"
        />
        {error ? <p className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
        <button
          type="submit"
          disabled={saving}
          className="mt-4 w-full rounded-full bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
        >
          {saving ? t('phoneSaving') : t('phoneSave')}
        </button>
      </form>
    </div>
  );
}
