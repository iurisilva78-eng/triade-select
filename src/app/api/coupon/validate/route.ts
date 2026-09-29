import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { avaliarCupom } from "@/lib/coupon";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { code, subtotal, freightCost } = await req.json();
  if (typeof code !== "string" || !code.trim()) return NextResponse.json({ error: "Informe o código." }, { status: 400 });

  const coupon = await prisma.coupon.findUnique({ where: { code: code.toUpperCase().trim() } });
  const result = avaliarCupom(coupon, Number(subtotal) || 0, Number(freightCost) || 0);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });

  return NextResponse.json({
    ok: true,
    couponId: coupon!.id,
    code: coupon!.code,
    type: coupon!.type,
    discount: result.discount,
    description: coupon!.description,
  });
}
