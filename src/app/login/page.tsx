'use client';

import { getSession, signIn } from 'next-auth/react';
import { useState } from 'react';

const adminPages = new Set(['/admin', '/admin/products', '/admin/discounts']);

export default function LoginPage() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      const result = await signIn('credentials', { email: form.get('email'), password: form.get('password'), redirect: false });
      if (result?.error === 'CredentialsSignin') return setError('Неверный email или пароль');
      if (!result?.ok || result.error) return setError('Вход временно недоступен');
      const session = await getSession();
      if (!session || !['ADMIN', 'MANAGER'].includes(session.user.role)) return setError('У этой учётной записи нет доступа к админке');
      const destination = new URLSearchParams(window.location.search).get('callbackUrl') ?? '/admin';
      window.location.assign(adminPages.has(destination) ? destination : '/admin');
    } catch {
      setError('Вход временно недоступен');
    } finally {
      setPending(false);
    }
  }

  return <div className="container-shell flex min-h-[70vh] items-center justify-center py-16">
    <form onSubmit={submit} className="w-full max-w-sm">
      <p className="text-[10px] uppercase tracking-[.2em] text-rose">Администрирование</p>
      <h1 className="display mt-2 text-5xl">Войти</h1>
      <div className="mt-10 space-y-5">
        <input required name="email" type="email" autoComplete="username" aria-label="Email" placeholder="Email" className="w-full border-b border-line py-3 text-sm outline-none focus:border-ink" />
        <input required name="password" type="password" autoComplete="current-password" aria-label="Пароль" placeholder="Пароль" className="w-full border-b border-line py-3 text-sm outline-none focus:border-ink" />
      </div>
      {error && <p role="alert" className="mt-5 text-sm text-red-600">{error}</p>}
      <button disabled={pending} className="mt-7 w-full bg-ink py-4 text-xs uppercase tracking-[.16em] text-white disabled:opacity-50">{pending ? 'Входим…' : 'Войти'}</button>
    </form>
  </div>;
}
