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
  /** manual: lo asignó el administrador. code: canjeó un código. provider: servicio de pagos. demo: compra de prueba (ya no se usa). */
  source: "manual" | "code" | "provider" | "demo";
}

/** Código de canje: la academia lo entrega después de confirmar el pago. */
export interface PlanCode {
  code: string;
  planId: string;
  days: number;
  /** Para quién es o cómo pagó, para el administrador. */
  note: string;
  status: "available" | "used" | "void";
  createdAt: string | null;
  usedByName: string | null;
  usedByEmail: string | null;
  usedAt: string | null;
}
