'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Gift, ImageOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { formatPrice } from '@/lib/utils';
import { useCart } from '@/store/cart';
import { isDisplayableProductImage } from '@/lib/product-images';

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  basePrice: number;
  compareAtPrice?: number | null;
  images: { url: string; alt: string }[];
  variants: { id: string; sku: string; price: number; size?: string | null; stock: number; compareAtPrice?: number | null }[];
};

export function ProductCard({ product, onHint }: { product: ProductCardData; onHint?: (id: string) => void }) {
  const add = useCart((state) => state.add);
  const available = product.variants.find((variant) => variant.stock > 0);
  const variant = available ?? product.variants[0];
  const image = product.images.find(({ url }) => isDisplayableProductImage(url));
  const currentPrice = variant?.price ?? product.basePrice;
  const compareAtPrice = variant?.compareAtPrice ?? product.compareAtPrice;
  const oldPrice = compareAtPrice && compareAtPrice > currentPrice ? compareAtPrice : null;

  return <motion.article initial={{ y: 12 }} whileInView={{ y: 0 }} viewport={{ once: true }} className="group relative">
    <Link href={`/product/${product.slug}`} aria-label={product.name}><div className="relative grid aspect-[.84] place-items-center overflow-hidden bg-champagne">
      {image ? <Image src={image.url} alt={image.alt || product.name} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover transition duration-700 group-hover:scale-105" /> : <ImageOff aria-hidden="true" className="text-black/35" />}
    </div></Link>
    <div className="pt-4"><p className="text-[10px] uppercase tracking-[.16em] text-black/45">Maison Zhanele</p><Link href={`/product/${product.slug}`} className="mt-1 block text-sm">{product.name}</Link>
      <div className="mt-2 flex items-center gap-2 text-sm"><span className={oldPrice ? 'font-medium text-rose' : ''}>{formatPrice(currentPrice)}</span>{oldPrice && <del className="text-xs text-black/35">{formatPrice(oldPrice)}</del>}</div>
      <div className="mt-3 flex gap-2"><button disabled={!available} className="flex-1 border border-ink px-3 py-2 text-[10px] uppercase tracking-[.12em] transition enabled:hover:bg-ink enabled:hover:text-white disabled:opacity-40" onClick={() => available && add({ variantId: available.id, productId: product.id, name: product.name, sku: available.sku, price: available.price, size: available.size, image: image?.url ?? '' })}>В корзину</button>{onHint && <button className="border border-line px-3" onClick={() => onHint(product.id)} aria-label="Намекнуть на подарок"><Gift size={15} /></button>}</div>
    </div>
  </motion.article>;
}
