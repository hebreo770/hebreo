import type { Bilingual } from "@/modules/academy/types";
import type { Currency, Interval, PlanLimits } from "./rules";

export interface Plan {
  id: string;
  name: Bilingual;
  description: Bilingual;
  /** Beneficios, uno por línea, en cada idioma. */
  benefits: { es: string[]; he: string[] };
  /** null = todavía sin precio (no se puede publicar). 0 = gratis. */
  price: number | null;
  currency: Currency;
  interval: Interval;
  limits: PlanLimits;
  status: "draft" | "published";
  /** El plan que tiene cualquiera que no pagó nada. */
  isDefault: boolean;
  order: number;
}

export interface Subscription {
  uid: string;
  planId: string;
  status: "active" | "cancelled" | "expired";
  startedAt: string | null;
  endsAt: string | null;
  /** manual: lo activó el administrador. provider: lo confirmó el servicio de pagos. demo: compra de prueba, sin cobro. */
  source: "manual" | "provider" | "demo";
}

export interface PlanRequest {
  id: string;
  uid: string;
  userName: string;
  userEmail: string;
  /** Si el correo no está verificado, conviene confirmar la identidad antes de activar. */
  emailVerified: boolean;
  planId: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string | null;
}
