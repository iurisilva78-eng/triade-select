import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { tentativaPermitida } from "@/lib/rate-limit";

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  // A API é paga por imagem. Sem login, o navegador usa a remoção local (canvas).
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const apiKey = process.env.REMOVEBG_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "REMOVEBG_API_KEY não configurada." }, { status: 503 });
  }

  if (!(await tentativaPermitida("remove-bg", (session.user as any).id, 10))) {
    return NextResponse.json({ error: "Muitas imagens em pouco tempo. Aguarde 15 minutos." }, { status: 429 });
  }

  const formData = await req.formData();
  const file = formData.get("image") as File | null;
  if (!file) {
    return NextResponse.json({ error: "Nenhuma imagem enviada." }, { status: 400 });
  }

  if (!file.type.startsWith("image/") || file.size > MAX_SIZE) {
    return NextResponse.json({ error: "Envie uma imagem de até 10 MB." }, { status: 400 });
  }

  const body = new FormData();
  body.append("image_file", file);
  body.append("size", "auto");

  const res = await fetch("https://api.remove.bg/v1.0/removebg", {
    method: "POST",
    headers: { "X-Api-Key": apiKey },
    body,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "Erro desconhecido");
    console.error("[remove-bg]", res.status, err);
    return NextResponse.json({ error: "Falha ao remover fundo." }, { status: 502 });
  }

  const buffer = await res.arrayBuffer();
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
