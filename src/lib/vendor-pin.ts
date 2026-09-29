import { timingSafeEqual } from "crypto";
import { prisma } from "./prisma";
import { ipDoVisitante, limparTentativas, tentativaPermitida } from "./rate-limit";

export const PIN_VALIDO = /^\d{6}$/;

/** Confere o PIN do vendedor. Devolve null se estiver certo, ou o erro a responder. */
export async function erroDoPin(
  pin: string | null | undefined,
  headers: Headers
): Promise<{ error: string; status: number } | null> {
  if (!pin) return { error: "PIN necessário.", status: 401 };

  const salvo = await prisma.siteConfig.findUnique({ where: { key: "vendor_pin" } });
  const correto = salvo?.value?.trim() || process.env.VENDOR_PIN?.trim() || "";
  // Sem PIN padrão: enquanto não houver um PIN de 6 dígitos salvo, o acesso fica fechado.
  if (!PIN_VALIDO.test(correto)) {
    return { error: "Cadastre um PIN de 6 dígitos em Admin > Configurações.", status: 503 };
  }

  const ip = ipDoVisitante(headers);
  if (!(await tentativaPermitida("pin", ip, 5))) {
    return { error: "Muitas tentativas. Aguarde 15 minutos.", status: 429 };
  }
  if (!PIN_VALIDO.test(pin) || !timingSafeEqual(Buffer.from(pin), Buffer.from(correto))) {
    return { error: "PIN inválido.", status: 401 };
  }
  await limparTentativas("pin", ip);
  return null;
}
