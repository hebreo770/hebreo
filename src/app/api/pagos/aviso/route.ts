import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { subscriptionsCol } from "@/modules/billing/repository";
import { paymentProvider } from "@/modules/billing/provider";
import { logError } from "@/modules/observability/logger";

/**
 * Avisos del servicio de pagos. Es la única forma de activar un plan pago sin el administrador:
 * el aviso tiene que venir firmado por el servicio. Sin servicio conectado, responde 501.
 */
export async function POST(request: Request) {
  const provider = paymentProvider();
  if (provider.id === "none") return NextResponse.json({ error: "Sin servicio de pagos conectado" }, { status: 501 });
  let event;
  try {
    event = await provider.verifyWebhook(request);
  } catch (error) {
    logError("billing.webhook", error);
    return NextResponse.json({ error: "Aviso inválido" }, { status: 400 });
  }
  if (!event) return NextResponse.json({ error: "Firma inválida" }, { status: 401 });

  const active = event.type === "paid" || event.type === "renewed";
  await subscriptionsCol().doc(event.uid).set(
    {
      planId: event.planId,
      status: active ? "active" : event.type === "cancelled" ? "cancelled" : "expired",
      endsAt: Timestamp.fromDate(new Date(event.endsAt)),
      source: "provider",
      providerRef: event.providerRef,
      updatedAt: FieldValue.serverTimestamp(),
      ...(event.type === "paid" ? { startedAt: FieldValue.serverTimestamp() } : {}),
    },
    { merge: true },
  );
  return NextResponse.json({ ok: true });
}
