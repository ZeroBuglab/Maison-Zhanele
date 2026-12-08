import Link from 'next/link';
import { db } from '@/lib/db';
import { ProductCard } from '@/components/product-card';
import { catalogSearchFilter, productCardInclude, publicProductFilter } from '@/lib/catalog';
import { getLocale, tr } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = await getLocale();
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 80) : '';
  const selectedCategory = typeof params.category === 'string' ? params.category.slice(0, 80) : '';
  const selectedCollection = typeof params.collection === 'string' ? params.collection.slice(0, 80) : '';
  const outlet = params.outlet === 'true';
  const [products, categories] = await Promise.all([
      db.product.findMany({
      where: {
        ...publicProductFilter,
        ...catalogSearchFilter(q),
        category: { ...publicProductFilter.category, ...(selectedCategory ? { slug: selectedCategory } : {}) },
        ...(selectedCollection ? { collection: { slug: selectedCollection } } : {}),
        ...(outlet ? { compareAtPrice: { not: null } } : {})
      },
      include: productCardInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    }),
      db.category.findMany({ where: { active: true }, orderBy: { name: 'asc' } })
    ]);

  const categoryLabel = (slug: string, name: string) => slug === 'rings' ? tr(locale, 'ring') : slug === 'necklaces' ? tr(locale, 'necklace') : slug === 'bracelets' ? tr(locale, 'bracelet') : name;
  return <div className="container-shell py-12 md:py-20"><div className="flex items-end justify-between border-b border-line pb-8"><div><p className="text-[10px] uppercase tracking-[.2em] text-rose">Maison Zhanele</p><h1 className="display mt-2 text-5xl">{tr(locale, 'catalog')}</h1><p className="mt-3 text-sm text-black/50">{locale === 'kk' ? 'Сіздің сәттеріңізге арналған әшекейлер' : 'Украшения, созданные для твоих моментов'}</p></div></div><nav aria-label="Категории каталога" className="mt-8 flex flex-wrap gap-x-7 gap-y-4 border-b border-line pb-4 text-xs uppercase tracking-[.13em] text-black/55"><Link href="/catalog" className={`border-b pb-4 transition hover:text-ink ${!selectedCategory ? 'border-ink text-ink' : 'border-transparent'}`}>{tr(locale, 'allJewelry')}</Link>{categories.map((category) => <Link key={category.slug} href={`/catalog?category=${category.slug}`} className={`border-b pb-4 transition hover:text-ink ${selectedCategory === category.slug ? 'border-ink text-ink' : 'border-transparent'}`}>{categoryLabel(category.slug, category.name)}</Link>)}<span className="ml-auto pb-4">{products.length} {locale === 'kk' ? 'тауар' : 'товаров'}</span></nav>{q && <p className="mt-6 text-sm">Поиск: <strong>«{q}»</strong></p>}<div className="mt-9 grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-6">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>{!products.length && <p className="py-20 text-center text-sm text-black/55">{tr(locale, 'emptyCategory')}</p>}</div>;
}
