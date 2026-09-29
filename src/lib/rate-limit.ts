import { createHash } from "crypto";
import { prisma } from "./prisma";

/**
 * Limite de tentativas guardado no banco, porque em ambiente serverless a
 * memória não é compartilhada entre instâncias. Usa a tabela site_config para
 * não exigir migração; estas chaves nunca são devolvidas pelas rotas.
 */
const JANELA_MIN = 15;

const chave = (escopo: string, id: string) =>
  `rl:${escopo}:${createHash("sha256").update(id).digest("hex").slice(0, 32)}`;

/** Conta a tentativa (de forma atômica) e diz se ela ainda está dentro do limite. */
export async function tentativaPermitida(escopo: string, id: string, max: number): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ value: string }[]>`
    INSERT INTO site_config (key, value, label, type, section, "updatedAt")
    VALUES (${chave(escopo, id)}, '1', 'Limite de tentativas', 'text', 'interno', now())
    ON CONFLICT (key) DO UPDATE SET
      value = CASE WHEN site_config."updatedAt" < now() - make_interval(mins => ${JANELA_MIN}::int)
        THEN '1' ELSE (site_config.value::int + 1)::text END,
      "updatedAt" = CASE WHEN site_config."updatedAt" < now() - make_interval(mins => ${JANELA_MIN}::int)
        THEN now() ELSE site_config."updatedAt" END
    RETURNING value`;
  return Number(rows[0].value) <= max;
}

export async function limparTentativas(escopo: string, id: string): Promise<void> {
  await prisma.siteConfig.deleteMany({ where: { key: chave(escopo, id) } });
}

type Cabecalhos = Headers | Record<string, string | string[] | undefined> | undefined;

/** IP do visitante, conforme informado pela plataforma de hospedagem. */
export function ipDoVisitante(headers: Cabecalhos): string {
  const ler = (nome: string) => {
    const v = headers instanceof Headers ? headers.get(nome) : headers?.[nome];
    return Array.isArray(v) ? v[0] : v;
  };
  return ler("x-real-ip") ?? ler("x-forwarded-for")?.split(",")[0].trim() ?? "desconhecido";
}
