import "server-only";

/**
 * Conector con el servicio de pagos. Hoy no hay ninguno conectado (PAYMENT_PROVIDER=none):
 * el alumno pide el plan y el administrador lo activa a mano cuando recibe el pago.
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

const none: PaymentProvider = {
  id: "none",
  async checkoutUrl() {
    return null;
  },
  async verifyWebhook() {
    return null;
  },
};

export function paymentProvider(): PaymentProvider {
  switch (process.env.PAYMENT_PROVIDER) {
    // case "lemonsqueezy": return lemonSqueezy;  ← cuando se conecte
    default:
      return none;
  }
}

/** ¿Hay un servicio de pago conectado? Si no, los planes se piden y se activan a mano. */
export const paymentsConnected = () => paymentProvider().id !== "none";
