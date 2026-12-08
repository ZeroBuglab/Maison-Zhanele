import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ImageOff } from 'lucide-react';
import { db } from '@/lib/db';
import { ProductBuyBox } from '@/components/product-buy-box';
import { GiftHint } from '@/components/gift-hint';
import { getLocale } from '@/lib/i18n';
import { publicProductFilter } from '@/lib/catalog';
import { isDisplayableProductImage } from '@/lib/product-images';
import { productSlugSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!productSlugSchema.safeParse(slug).success) notFound();

  const [product, locale] = await Promise.all([
    db.product.findFirst({
      where: { slug, ...publicProductFilter },
      include: { images: { orderBy: { sortOrder: 'asc' } }, variants: { where: { active: true }, orderBy: { price: 'asc' } } }
    }),
    getLocale()
  ]);
  if (!product) notFound();

  const kk = locale === 'kk';
  const images = product.images.filter((image) => isDisplayableProductImage(image.url));
  const variants = product.variants;
  const defaultVariant = variants.find((variant) => variant.stock > 0) ?? variants[0];

  return <div className="container-shell py-8 md:py-14">
    <div className="grid gap-10 md:grid-cols-[1.1fr_.9fr] md:gap-16">
      <div className="grid grid-cols-2 gap-2">
        {!images.length && <div className="col-span-2 grid aspect-[1.1] place-items-center bg-champagne text-black/35"><ImageOff aria-hidden="true" /></div>}
        {images.map((image, index) => <div key={image.id} className={`relative overflow-hidden bg-champagne ${index === 0 ? 'col-span-2 aspect-[1.1]' : 'aspect-square'}`}>
          <Image src={image.url} alt={image.alt} fill sizes={index === 0 ? '(max-width: 768px) 100vw, 60vw' : '(max-width: 768px) 50vw, 30vw'} className="object-cover" priority={index === 0} />
        </div>)}
      </div>
      <div className="md:sticky md:top-28 md:h-fit">
        <p className="text-[10px] uppercase tracking-[.2em] text-rose">Maison Zhanele · {defaultVariant?.sku ?? product.sku}</p>
        <h1 className="display mt-3 text-4xl leading-tight md:text-5xl">{product.name}</h1>
        <p className="mt-7 border-y border-line py-6 text-sm leading-7 text-black/65">{product.description}</p>
        <ProductBuyBox product={{
          id: product.id, name: product.name, image: images[0]?.url ?? '',
          basePrice: product.basePrice, compareAtPrice: product.compareAtPrice, variants
        }} />
        <div className="mt-7 flex gap-5 border-t border-line pt-5 text-xs text-black/55">
          <span>{kk ? 'Жеткізу бөлек төленеді' : 'Доставка оплачивается отдельно'}</span><span>·</span>
          <span>{kk ? '14 күн ішінде қайтару' : 'Возврат 14 дней'}</span>
        </div>
      </div>
    </div>
    <GiftHint productId={product.id} />
  </div>;
}
