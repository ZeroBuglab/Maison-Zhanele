/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Pencil, Plus, Upload, X } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { jsonRequest, requestJson } from '@/lib/client-api';
import { isDisplayableProductImage, isPublicBlobUrl, MAX_PRODUCT_IMAGES, MAX_PRODUCT_IMAGE_BYTES } from '@/lib/product-images';

type Category = { id: string; name: string; slug: string; active: boolean };
type Product = {
  id: string;
  name: string;
  sku: string;
  description: string;
  basePrice: number;
  compareAtPrice: number | null;
  categoryId: string;
  active: boolean;
  images: { url: string }[];
  variants: { id: string; price: number; stock: number }[];
  category: Category;
};
type FormState = { name: string; description: string; basePrice: string; compareAtPrice: string; categoryId: string; stock: string; imageUrls: string[] };

const emptyForm: FormState = { name: '', description: '', basePrice: '', compareAtPrice: '', categoryId: '', stock: '0', imageUrls: [] };

export function ProductManager() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [categoryName, setCategoryName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const editing = products.find((product) => product.id === editingId);
  const categoryOptions = categories.filter((category) => category.active || category.id === editing?.categoryId);

  async function load() {
    try {
      const data = await requestJson<{ products: Product[]; categories: Category[] }>('/api/admin/products', 'Не удалось загрузить товары');
      setProducts(data.products);
      setCategories(data.categories);
      setForm((current) => ({ ...current, categoryId: current.categoryId || data.categories.find((item) => item.active)?.id || '' }));
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function edit(product: Product) {
    setEditingId(product.id);
    setForm({ name: product.name, description: product.description, basePrice: String(product.basePrice), compareAtPrice: product.compareAtPrice === null ? '' : String(product.compareAtPrice), categoryId: product.categoryId, stock: String(product.variants.reduce((sum, variant) => sum + variant.stock, 0)), imageUrls: product.images.map((image) => image.url) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function reset() {
    setEditingId(null);
    setForm({ ...emptyForm, categoryId: categories.find((item) => item.active)?.id ?? '' });
  }

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (files.length + form.imageUrls.length > MAX_PRODUCT_IMAGES) {
      return setNotice(`Можно добавить не более ${MAX_PRODUCT_IMAGES} изображений`);
    }
    setNotice('');
    setUploading(true);
    try {
      for (const file of files) {
        if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
          setNotice(`${file.name} превышает 4 МБ`);
          continue;
        }
        const data = new FormData();
        data.append('file', file);
        try {
          const { url } = await requestJson<{ url: string }>('/api/admin/uploads', 'Не удалось загрузить изображение', { method: 'POST', body: data });
          if (!isPublicBlobUrl(url)) throw new Error('Хранилище вернуло некорректный адрес изображения');
          setForm((current) => ({ ...current, imageUrls: [...current.imageUrls, url] }));
        } catch (error) {
          setNotice((error as Error).message);
        }
      }
    } finally {
      setUploading(false);
    }
  }

  async function mutate(action: () => Promise<void>, message: string) {
    setBusy(true);
    setNotice('');
    try {
      await action();
      setNotice(message);
      await load();
      router.refresh();
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || uploading) return;
    const basePrice = Number(form.basePrice);
    const compareAtPrice = form.compareAtPrice ? Number(form.compareAtPrice) : null;
    const imagesChanged = !editing || editing.images.length !== form.imageUrls.length
      || editing.images.some((image, index) => image.url !== form.imageUrls[index]);
    const payload = {
      name: form.name, description: form.description, categoryId: form.categoryId,
      ...(editing?.basePrice !== basePrice && { basePrice }),
      ...(editing?.compareAtPrice !== compareAtPrice && { compareAtPrice }),
      ...(imagesChanged && { imageUrls: form.imageUrls }),
      ...(!editingId && { variants: [{ price: basePrice, stock: Number(form.stock) }] })
    };
    await mutate(async () => {
      await requestJson(editingId ? `/api/admin/products/${editingId}` : '/api/admin/products',
        'Не удалось сохранить товар', jsonRequest(editingId ? 'PATCH' : 'POST', payload));
      reset();
    }, editingId ? 'Товар обновлён' : 'Товар добавлен');
  }

  async function setActive(product: Product) {
    if (product.active && !window.confirm('Скрыть товар из каталога?')) return;
    await mutate(async () => {
      await requestJson(`/api/admin/products/${product.id}`, 'Не удалось изменить статус товара',
        product.active ? { method: 'DELETE' } : jsonRequest('PATCH', { active: true }));
    }, product.active ? 'Товар скрыт из каталога' : 'Товар снова опубликован');
  }

  async function addCategory(event: React.FormEvent) {
    event.preventDefault();
    if (!categoryName.trim()) return;
    await mutate(async () => {
      await requestJson('/api/admin/categories', 'Не удалось добавить категорию', jsonRequest('POST', { name: categoryName }));
      setCategoryName('');
    }, 'Категория добавлена');
  }

  async function toggleCategory(category: Category) {
    await mutate(async () => {
      await requestJson(`/api/admin/categories/${category.id}`, 'Не удалось изменить статус категории', jsonRequest('PATCH', { active: !category.active }));
      if (category.active && !editingId) {
        setForm((current) => current.categoryId === category.id ? { ...current, categoryId: '' } : current);
      }
    }, category.active ? 'Категория скрыта' : 'Категория опубликована');
  }

  return <fieldset disabled={busy || uploading || loading} className="grid gap-8 lg:grid-cols-[380px_1fr]">
    <form onSubmit={submit} className="h-fit bg-white p-6">
      <div className="flex items-center justify-between"><h2 className="display text-2xl">{editingId ? 'Редактировать товар' : 'Новый товар'}</h2>{editingId && <button type="button" onClick={reset} aria-label="Отменить редактирование"><X size={18} /></button>}</div>
      <p className="mt-2 text-xs leading-5 text-black/50">Внутренний код создаётся автоматически и заполнять его не нужно.</p>
      <div className="mt-6 space-y-4">
        <input required placeholder="Название" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="admin-input" />
        <select required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className="admin-input"><option value="">Категория</option>{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name}{!category.active ? ' (скрыта)' : ''}</option>)}</select>
        <textarea required rows={4} placeholder="Описание" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="admin-input resize-none" />
        <div className="grid grid-cols-2 gap-3"><label className="text-xs">Цена сейчас<input required type="number" min="0" value={form.basePrice} onChange={(event) => setForm({ ...form, basePrice: event.target.value })} className="admin-input mt-2" /></label><label className="text-xs">Старая цена<input type="number" min="0" value={form.compareAtPrice} onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })} className="admin-input mt-2" /></label></div>
        {!editingId && <label className="text-xs">Остаток<input type="number" min="0" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} className="admin-input mt-2" /></label>}
        <label className="flex cursor-pointer items-center justify-center gap-2 border border-dashed border-line px-4 py-4 text-xs"><Upload size={16} /> {uploading ? 'Загрузка изображений…' : 'Загрузить изображения (до 4 МБ)'}<input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple onChange={upload} className="sr-only" /></label>
        {form.imageUrls.length > 0 && <div className="grid grid-cols-3 gap-2">{form.imageUrls.map((url, index) => <div key={`${url}-${index}`} className="relative aspect-square bg-champagne">{isDisplayableProductImage(url) && <img src={url} alt="" className="h-full w-full object-cover" />}<button type="button" onClick={() => setForm({ ...form, imageUrls: form.imageUrls.filter((item) => item !== url) })} className="absolute right-1 top-1 rounded-full bg-white p-1"><X size={12} /></button></div>)}</div>}
      </div>
      <p role="status" className="mt-4 text-sm text-rose">{notice}</p>
      <button disabled={busy || uploading || !categoryOptions.length} className="mt-6 flex w-full items-center justify-center gap-2 bg-ink py-4 text-xs uppercase tracking-[.14em] text-white disabled:opacity-50">{busy ? 'Сохраняем…' : <><Plus size={15} /> {editingId ? 'Сохранить изменения' : 'Добавить товар'}</>}</button>
    </form>
    <section className="space-y-8">
      <div className="bg-white p-6"><div className="flex items-center justify-between"><h2 className="display text-2xl">Товары</h2><span className="text-xs text-black/45">{products.length} позиций</span></div><div className="mt-5 overflow-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="border-b border-line text-[10px] uppercase tracking-[.12em] text-black/45"><tr><th className="py-3">Товар</th><th>Категория</th><th>Цена</th><th>Остаток</th><th /></tr></thead><tbody>{products.map((product) => <tr key={product.id} className={`border-b border-line ${!product.active ? 'opacity-50' : ''}`}><td className="py-4"><div className="flex items-center gap-3">{product.images[0] && isDisplayableProductImage(product.images[0].url) && <img src={product.images[0].url} alt="" className="h-12 w-10 object-cover" />}<div><p>{product.name}</p><span className={`text-[10px] uppercase ${product.active && product.category.active ? 'text-green-700' : 'text-red-500'}`}>{!product.active ? 'Скрыт' : product.category.active ? 'Активен' : 'Категория скрыта'}</span></div></div></td><td>{product.category.name}</td><td><span className={product.compareAtPrice ? 'text-rose' : ''}>{formatPrice(product.basePrice)}</span>{product.compareAtPrice && <del className="ml-2 text-black/35">{formatPrice(product.compareAtPrice)}</del>}</td><td>{product.variants.reduce((sum, variant) => sum + variant.stock, 0)}</td><td><div className="flex justify-end gap-3"><button onClick={() => edit(product)} aria-label="Редактировать"><Pencil size={15} /></button><button onClick={() => setActive(product)} aria-label={product.active ? 'Скрыть' : 'Показать'}>{product.active ? <EyeOff size={15} className="text-red-500" /> : <Eye size={15} className="text-green-700" />}</button></div></td></tr>)}</tbody></table>{!products.length && <p className="py-12 text-center text-sm text-black/50">{loading ? 'Загрузка…' : 'Товаров пока нет.'}</p>}</div></div>
      <div className="bg-white p-6"><h2 className="display text-2xl">Категории каталога</h2><p className="mt-2 text-xs leading-5 text-black/50">Можно добавить новую категорию или скрыть ненужную — например, «Шармы». Товары из скрытой категории не показываются покупателям.</p><form onSubmit={addCategory} className="mt-5 flex gap-2"><input required value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="Название новой категории" className="admin-input" /><button className="shrink-0 bg-ink px-4 text-xs uppercase text-white"><Plus size={15} /></button></form><div className="mt-5 grid gap-2 sm:grid-cols-2">{categories.map((category) => <div key={category.id} className="flex items-center justify-between border border-line px-3 py-3 text-sm"><span>{category.name}</span><button type="button" onClick={() => toggleCategory(category)} className={`text-xs ${category.active ? 'text-red-500' : 'text-green-700'}`}>{category.active ? 'Скрыть' : 'Показать'}</button></div>)}</div></div>
    </section>
  </fieldset>;
}
