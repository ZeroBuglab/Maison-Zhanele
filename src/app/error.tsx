'use client';

import { useLanguage } from '@/components/language-provider';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { locale } = useLanguage();
  const kk = locale === 'kk';
  return <section className="container-shell py-24 text-center">
    <h1 className="display text-4xl">{kk ? 'Бет уақытша қолжетімсіз' : 'Страница временно недоступна'}</h1>
    <button onClick={reset} className="mt-6 border border-ink px-6 py-3 text-sm">{kk ? 'Қайталап көру' : 'Повторить попытку'}</button>
  </section>;
}
