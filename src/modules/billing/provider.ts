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

/** Ningún servicio conectado: el alumno pide el plan y el administrador lo activa. */
const NONE: PaymentProvider = {
  id: "none",
  async checkoutUrl() {
    return null;
  },
  async verifyWebhook() {
    return null;
  },
};

/**
 * Pagos de prueba (PAYMENT_PROVIDER=demo): para mostrar y probar la compra completa sin cobrar.
 * El formulario de tarjeta no envía ningún dato al servidor; la suscripción queda marcada como "demo".
 * Apagarlo antes de cobrar de verdad.
 */
const DEMO: PaymentProvider = { ...NONE, id: "demo" };

export function paymentProvider(): PaymentProvider {
  // Cuando se conecte un servicio real (por ejemplo Lemon Squeezy), se agrega acá.
  return process.env.PAYMENT_PROVIDER === "demo" ? DEMO : NONE;
}

/** ¿Están activos los pagos de prueba? */
export const demoPayments = () => paymentProvider().id === "demo";

/** ¿Hay un servicio de pago real conectado? Si no, los planes se piden y se activan a mano. */
export const paymentsConnected = () => !["none", "demo"].includes(paymentProvider().id);
