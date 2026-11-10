import type { Plan } from "../../src/modules/billing/types";

/**
 * Planes iniciales según el documento del proyecto. Los pagos quedan en borrador y sin precio:
 * el administrador pone los precios y los publica desde el panel. Solo el gratuito está publicado.
 */
export const PLANS: Plan[] = [
  {
    id: "gratis",
    name: { es: "Gratis", he: "חינם" },
    description: { es: "Para conocer la academia y empezar a vivir en español.", he: "כדי להכיר את האקדמיה ולהתחיל לחיות בספרדית." },
    benefits: {
      es: ["Primera semana de cada curso", "Los dos primeros días de la ciudad", "Algunas conversaciones con IA por día", "La plaza y los desafíos"],
      he: ["השבוע הראשון של כל קורס", "שני הימים הראשונים בעיר", "כמה שיחות עם בינה מלאכותית ביום", "הכיכר והאתגרים"],
    },
    price: 0,
    currency: "USD",
    interval: "month",
    limits: { courseWeeks: 1, missionDays: 2, aiTurnsPerDay: 15, voicePerDay: 20, callsPerMonth: 0, groupCalls: false, certificates: false },
    status: "published",
    isDefault: true,
    order: 1,
  },
  {
    id: "academia",
    name: { es: "Academia", he: "אקדמיה" },
    description: { es: "Todos los cursos, la ciudad completa y más práctica con IA.", he: "כל הקורסים, העיר כולה ויותר תרגול עם בינה מלאכותית." },
    benefits: {
      es: ["Cursos completos con videos y evaluaciones", "Todas las aventuras de la ciudad", "Más conversaciones con IA", "Seguimiento del progreso", "Certificados"],
      he: ["קורסים מלאים עם סרטונים ומבחנים", "כל ההרפתקאות בעיר", "יותר שיחות עם בינה מלאכותית", "מעקב התקדמות", "תעודות"],
    },
    price: null,
    currency: "USD",
    interval: "month",
    limits: { courseWeeks: null, missionDays: null, aiTurnsPerDay: 80, voicePerDay: 120, callsPerMonth: 0, groupCalls: false, certificates: true },
    status: "draft",
    isDefault: false,
    order: 2,
  },
  {
    id: "academia-profesor",
    name: { es: "Academia + Profesor", he: "אקדמיה + מורה" },
    description: { es: "Todo lo anterior y una videollamada privada por semana.", he: "כל מה שלמעלה ושיחת וידאו פרטית כל שבוע." },
    benefits: {
      es: ["Todo lo del plan Academia", "Videollamada privada semanal", "Informe personalizado", "Correcciones y seguimiento", "Encuentros grupales"],
      he: ["כל מה שבתוכנית אקדמיה", "שיחת וידאו פרטית שבועית", "דוח אישי", "תיקונים ומעקב", "מפגשים קבוצתיים"],
    },
    price: null,
    currency: "USD",
    interval: "month",
    limits: { courseWeeks: null, missionDays: null, aiTurnsPerDay: 120, voicePerDay: 200, callsPerMonth: 4, groupCalls: true, certificates: true },
    status: "draft",
    isDefault: false,
    order: 3,
  },
  {
    id: "club",
    name: { es: "Club de conversación", he: "מועדון שיחה" },
    description: { es: "Encuentros grupales con el profesor para practicar con otros alumnos.", he: "מפגשים קבוצתיים עם המורה לתרגול עם תלמידים אחרים." },
    benefits: {
      es: ["Encuentros grupales organizados por el profesor", "Práctica con otros alumnos", "La plaza y los desafíos"],
      he: ["מפגשים קבוצתיים שהמורה מארגן", "תרגול עם תלמידים אחרים", "הכיכר והאתגרים"],
    },
    price: null,
    currency: "USD",
    interval: "month",
    limits: { courseWeeks: 1, missionDays: 2, aiTurnsPerDay: 30, voicePerDay: 40, callsPerMonth: 0, groupCalls: true, certificates: false },
    status: "draft",
    isDefault: false,
    order: 4,
  },
];
