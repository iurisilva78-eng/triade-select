import type { Coupon } from "@prisma/client";

/** Cupons de cashback valem uma vez, inclusive os antigos, criados sem limite de usos. */
export const limiteDeUsos = (coupon: Coupon): number | null =>
  coupon.maxUses ?? (coupon.code.startsWith("CASHBACK30-") ? 1 : null);

/** Regras do cupom, usadas na prévia do checkout e na criação do pedido. */
export function avaliarCupom(
  coupon: Coupon | null,
  subtotal: number,
  frete: number
): { error: string; status: number } | { discount: number } {
  if (!coupon || !coupon.active) return { error: "Cupom inválido ou inativo.", status: 404 };
  if (coupon.expiresAt && new Date() > coupon.expiresAt) return { error: "Cupom expirado.", status: 400 };
  const limite = limiteDeUsos(coupon);
  if (limite !== null && coupon.uses >= limite) return { error: "Cupom esgotado.", status: 400 };

  const total = subtotal + frete;
  if (total < coupon.minOrderValue) {
    return {
      error: `Pedido mínimo de R$ ${coupon.minOrderValue.toFixed(2).replace(".", ",")} para usar este cupom.`,
      status: 400,
    };
  }

  let discount = 0;
  if (coupon.type === "percent") discount = (total * coupon.value) / 100;
  else if (coupon.type === "fixed") discount = coupon.value;
  else if (coupon.type === "shipping") discount = Math.min(coupon.value, frete);

  return { discount: Math.round(Math.min(Math.max(discount, 0), total) * 100) / 100 };
}
