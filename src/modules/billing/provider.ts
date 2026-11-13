import "server-only";

/**
 * Conector con un servicio de pagos. Hoy no hay ninguno: el interesado escribe por WhatsApp,
 * paga por transferencia y la academia le manda un código que canjea en Mi plan (ver codes.ts).
 *
 * Para conectar uno (por ejemplo Lemon Squeezy) hay que implementar esta interfaz:
 * - checkoutUrl: arma el enlace de pago del servicio para ese plan y esa persona.
 * - verifyWebhook: comprueba la firma del aviso que manda el servicio y devuelve qué pasó.
 * La suscripción se activa SOLO cuando llega ese aviso firmado al servidor
 * (/api/pagos/aviso), nunca porque el navegador diga que pagó. No se guardan datos de tarjetas.
 */
export interface PaymentEvent {
  type: "paid" | "renewed" | "cancelled" | "expired";
  uid: string;
  planId: string;
  /** Fin del período pagado. */
  endsAt: string;
  providerRef: string;
}

export interface PaymentProvider {
  id: string;
  checkoutUrl(input: { planId: string; uid: string; email: string; locale: string }): Promise<string | null>;
  verifyWebhook(request: Request): Promise<PaymentEvent | null>;
}

/** Ningún servicio conectado. */
const NONE: PaymentProvider = {
  id: "none",
  async checkoutUrl() {
    return null;
  },
  async verifyWebhook() {
    return null;
  },
};

export function paymentProvider(): PaymentProvider {
  // Cuando se conecte un servicio real (por ejemplo Lemon Squeezy), se agrega acá.
  return NONE;
}

/** ¿Hay un servicio de pago conectado? Hoy no: se paga por transferencia (coordinada por WhatsApp) y se canjea un código. */
export const paymentsConnected = () => paymentProvider().id !== "none";
