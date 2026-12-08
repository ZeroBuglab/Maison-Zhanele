import type { CartProduct } from '@/store/cart';

const configuredNumber = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP?.replace(/\D/g, '') ?? '';
export const whatsappNumber = /^[1-9]\d{7,14}$/.test(configuredNumber) ? configuredNumber : null;

export function whatsappLink(message: string) {
  return whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}` : null;
}

export function orderWhatsAppMessage(items: CartProduct[]) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const lines = items.map((item) => `• ${item.name} × ${item.quantity} — ${item.price * item.quantity} ₸`).join('\n');
  return `Здравствуйте! Хочу заказать:\n${lines}\n\nСумма товаров: ${subtotal} ₸\n\nПожалуйста, подтвердите наличие, стоимость доставки и отправьте способы оплаты.`;
}
