'use client';

import { useState } from 'react';
import { Ruler } from 'lucide-react';
import { useCart } from '@/store/cart';
import { formatPrice } from '@/lib/utils';
import { SizeGuideModal } from './size-guide-modal';
import { useLanguage } from './language-provider';

type Product = {
  id: string;
  name: string;
  image: string;
  basePrice: number;
  compareAtPrice: number | null;
  variants: { id: string; sku: string; price: number; compareAtPrice?: number | null; size?: string | null; stock: number }[];
};

export function ProductBuyBox({ product }: { product: Product }) {
  const [selectedId, setSelectedId] = useState<string>();
  const [guide, setGuide] = useState(false);
  const add = useCart((state) => state.add);
  const { t } = useLanguage();
  const selected = product.variants.find((variant) => variant.id === selectedId && variant.stock > 0)
    ?? product.variants.find((variant) => variant.stock > 0) ?? product.variants[0];
  const price = selected?.price ?? product.basePrice;
  const compareAtPrice = selected?.compareAtPrice ?? product.compareAtPrice;
  const oldPrice = compareAtPrice !== null && compareAtPrice > price ? compareAtPrice : null;

  return <div className="mt-7">
    <div className="mb-7 flex items-center gap-3 text-xl">
      <span className={oldPrice ? 'font-medium text-rose' : ''}>{formatPrice(price)}</span>
      {oldPrice && <del className="text-sm text-black/35">{formatPrice(oldPrice)}</del>}
    </div>
    {product.variants.length > 0 && <>
      <div className="flex items-center justify-between text-xs uppercase tracking-[.12em]">
        <span>{selected?.size ? t('size') : t('variant')}</span>
        <button onClick={() => setGuide(true)} className="flex items-center gap-2 underline underline-offset-4"><Ruler size={14} /> {t('sizeGuide')}</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {product.variants.map((variant) => <button key={variant.id} disabled={variant.stock < 1} onClick={() => setSelectedId(variant.id)} className={`min-w-14 border px-4 py-3 text-sm ${selected?.id === variant.id ? 'border-ink bg-ink text-white' : 'border-line'} disabled:cursor-not-allowed disabled:opacity-30`}>
          {variant.size ?? formatPrice(variant.price)}
        </button>)}
      </div>
    </>}
    <button disabled={!selected || selected.stock < 1} onClick={() => selected && add({
      variantId: selected.id, productId: product.id, name: product.name, sku: selected.sku,
      price: selected.price, image: product.image, size: selected.size
    })} className="mt-6 w-full bg-ink py-4 text-xs uppercase tracking-[.18em] text-white transition hover:bg-rose disabled:opacity-40">{t('addToCart')}</button>
    <SizeGuideModal open={guide} onClose={() => setGuide(false)} />
  </div>;
}
