'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { jsonRequest, requestJson } from '@/lib/client-api';

type Discount = { id: string; code: string; percent: number | null; amount: number | null; minTotal: number; active: boolean; expiresAt: string | null };

export function DiscountManager() {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [form, setForm] = useState({ code: '', type: 'percent', value: '', minTotal: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const data = await requestJson<{ discounts: Discount[] }>('/api/admin/discounts', 'Не удалось загрузить скидки');
      setDiscounts(data.discounts);
    } catch (error) {
      setNotice((error as Error).message);
    }
  }
  useEffect(() => { void load(); }, []);

  async function mutate(url: string, options: RequestInit, fallback: string) {
    setBusy(true);
    setNotice('');
    try {
      await requestJson(url, fallback, options);
      await load();
      return true;
    } catch (error) {
      setNotice((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const payload = {
      code: form.code, percent: form.type === 'percent' ? Number(form.value) : null,
      amount: form.type === 'amount' ? Number(form.value) : null, minTotal: Number(form.minTotal || 0)
    };
    if (await mutate('/api/admin/discounts', jsonRequest('POST', payload), 'Не удалось создать скидку')) {
      setForm({ code: '', type: 'percent', value: '', minTotal: '' });
    }
  }

  async function toggle(discount: Discount) {
    await mutate(`/api/admin/discounts/${discount.id}`, jsonRequest('PATCH', { active: !discount.active }), 'Не удалось изменить скидку');
  }

  async function remove(id: string) {
    if (window.confirm('Удалить скидку?')) {
      await mutate(`/api/admin/discounts/${id}`, { method: 'DELETE' }, 'Не удалось удалить скидку');
    }
  }
  return <fieldset disabled={busy} className="grid gap-8 lg:grid-cols-[340px_1fr]"><form onSubmit={submit} className="h-fit bg-white p-6"><h2 className="display text-2xl">Новая скидка</h2><div className="mt-6 space-y-4"><input required placeholder="Промокод, например WELCOME10" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} className="admin-input" /><div className="grid grid-cols-2 gap-2"><select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} className="admin-input"><option value="percent">Процент</option><option value="amount">Сумма, ₸</option></select><input required type="number" min="0" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} placeholder="Размер" className="admin-input" /></div><input type="number" min="0" value={form.minTotal} onChange={(event) => setForm({ ...form, minTotal: event.target.value })} placeholder="Минимальная сумма заказа" className="admin-input" /></div>{notice && <p role="status" className="mt-4 text-sm text-rose">{notice}</p>}<button className="mt-6 w-full bg-ink py-4 text-xs uppercase tracking-[.14em] text-white">Создать скидку</button></form><section className="bg-white p-6"><h2 className="display text-2xl">Скидки</h2><div className="mt-5 overflow-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="border-b border-line text-[10px] uppercase tracking-[.12em] text-black/45"><tr><th className="py-3">Код</th><th>Размер</th><th>От суммы</th><th>Статус</th><th /></tr></thead><tbody>{discounts.map((discount) => <tr key={discount.id} className="border-b border-line"><td className="py-4 font-medium">{discount.code}</td><td>{discount.percent ? `${discount.percent}%` : `${discount.amount?.toLocaleString('ru-KZ')} ₸`}</td><td>{discount.minTotal.toLocaleString('ru-KZ')} ₸</td><td><button onClick={() => toggle(discount)} className={discount.active ? 'text-green-700' : 'text-black/40'}>{discount.active ? 'Активна' : 'Выключена'}</button></td><td><button onClick={() => remove(discount.id)} aria-label="Удалить скидку"><Trash2 size={15} className="text-red-500" /></button></td></tr>)}</tbody></table>{!discounts.length && <p className="py-12 text-center text-sm text-black/50">Скидок пока нет.</p>}</div></section></fieldset>;
}
