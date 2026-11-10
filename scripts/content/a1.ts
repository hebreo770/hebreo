// Contenido inicial del curso A1. Se usa para cargar el simulador y para la carga inicial
// del proyecto real (npm run contenido:a1 -- --produccion). Los videos se suben desde el panel.
// IMPORTANTE: los textos en hebreo deben pasar por la revisión de un hablante nativo.

import type { Bilingual, Question, Quiz } from "../../src/modules/academy/types";

const quiz = (questions: Question[]): Quiz => ({
  passPercent: 80,
  maxAttempts: 3,
  timeLimitSec: null,
  shuffle: true,
  feedback: "immediate",
  questions,
});

const opts = (prefix: string, ...texts: string[]) => texts.map((text, i) => ({ id: `${prefix}-o${i}`, text }));
const pairs = (prefix: string, ...items: [string, string][]) => items.map(([left, right], i) => ({ id: `${prefix}-p${i}`, left, right }));

export const A1_COURSE = {
  id: "a1-primeros-pasos",
  level: "A1" as const,
  title: { es: "Español A1 · Primeros pasos", he: "ספרדית A1 · צעדים ראשונים" },
  description: {
    es: "Desde cero: presentarte, saludar, contar y resolver tus primeras situaciones en español.",
    he: "מאפס: להציג את עצמכם, לברך, לספור ולהסתדר במצבים הראשונים בספרדית.",
  },
  status: "published" as const,
  order: 0,
  unlockMode: "auto" as const,
  requireVideo: true,
  requirePass: true,
};

export const A1_WEEKS: { id: string; title: Bilingual; order: number }[] = [
  { id: "a1-s1", title: { es: "Semana 1 · Mi llegada", he: "שבוע 1 · ההגעה שלי" }, order: 0 },
  { id: "a1-s2", title: { es: "Semana 2 · En el café", he: "שבוע 2 · בבית הקפה" }, order: 1 },
];

export const A1_LESSONS: {
  id: string;
  weekId: string;
  order: number;
  title: Bilingual;
  description: Bilingual;
  quiz: Quiz;
}[] = [
  {
    id: "a1-s1-l1",
    weekId: "a1-s1",
    order: 0,
    title: { es: "Presentarse", he: "להציג את עצמנו" },
    description: {
      es: "Decí tu nombre, de dónde sos y preguntale lo mismo a otra persona.",
      he: "אומרים מה השם שלנו, מאיפה אנחנו, ושואלים את אותו הדבר מישהו אחר.",
    },
    quiz: quiz([
      {
        id: "l1q1", type: "translate",
        prompt: { es: "¿Cómo se dice «שמי דנה» en español?", he: "איך אומרים «שמי דנה» בספרדית?" },
        options: opts("l1q1", "Me llamo Dana.", "Yo llamo Dana.", "Mi llamo Dana."), correctOptionId: "l1q1-o0",
        explanation: {
          es: "Se dice «me llamo». «Yo llamo» significa «yo hago una llamada».",
          he: "אומרים «me llamo». הצירוף «yo llamo» פירושו «אני מתקשר/ת».",
        },
      },
      {
        id: "l1q2", type: "fill",
        prompt: { es: "Completá la frase.", he: "השלימו את המשפט." },
        sentence: "Yo ___ de Israel.", accepted: ["soy"],
        explanation: {
          es: "Para decir de dónde sos usamos el verbo «ser»: «soy de…».",
          he: "כדי לומר מאיפה אתם משתמשים בפועל ser: ‏«soy de...» (אני מ...).",
        },
      },
      {
        id: "l1q3", type: "choice",
        prompt: { es: "¿Qué respondés a «¿Cómo te llamás?»?", he: "מה עונים לשאלה «¿Cómo te llamás?» (איך קוראים לך?)" },
        options: opts("l1q3", "Me llamo David.", "Tengo 30 años.", "Soy de Tel Aviv."), correctOptionId: "l1q3-o0",
        explanation: {
          es: "La pregunta es por tu nombre. Las otras respuestas hablan de la edad y del lugar de origen.",
          he: "השאלה היא על השם. התשובות האחרות מדברות על גיל ועל מקום.",
        },
      },
      {
        id: "l1q4", type: "order",
        prompt: { es: "Ordená las palabras.", he: "סדרו את המילים." },
        answer: "Yo soy de Haifa",
        explanation: {
          es: "El orden básico es persona + verbo + resto: «Yo soy de Haifa».",
          he: "הסדר הבסיסי הוא נושא + פועל + השאר, כמו בעברית: «Yo soy de Haifa».",
        },
      },
      {
        id: "l1q5", type: "match",
        prompt: { es: "Uní cada palabra con su traducción.", he: "התאימו כל מילה לתרגום שלה." },
        pairs: pairs("l1q5", ["nombre", "שם"], ["país", "ארץ"], ["ciudad", "עיר"], ["¿de dónde?", "מאיפה?"]),
        explanation: { es: "Repasá el vocabulario de la lección.", he: "חזרו על אוצר המילים של השיעור." },
      },
      {
        id: "l1q6", type: "listen",
        prompt: { es: "Escuchá y elegí qué significa.", he: "האזינו ובחרו מה המשמעות." },
        speak: "¿De dónde sos?",
        options: opts("l1q6", "מאיפה את/ה?", "איך קוראים לך?", "בן/בת כמה את/ה?"), correctOptionId: "l1q6-o0",
        explanation: {
          es: "«¿De dónde sos?» pregunta por tu origen. «Sos» es la forma rioplatense de «eres».",
          he: "‏«¿De dónde sos?» = מאיפה את/ה? המילה sos היא הצורה הארגנטינאית של eres (את/ה).",
        },
      },
    ]),
  },
  {
    id: "a1-s1-l2",
    weekId: "a1-s1",
    order: 1,
    title: { es: "Saludos y despedidas", he: "ברכות ופרידות" },
    description: {
      es: "Saludá según el momento del día y despedite con naturalidad.",
      he: "מברכים לפי שעות היום ונפרדים בטבעיות.",
    },
    quiz: quiz([
      {
        id: "l2q1", type: "translate",
        prompt: { es: "¿Cómo se dice «בוקר טוב»?", he: "איך אומרים «בוקר טוב»?" },
        options: opts("l2q1", "Buenos días", "Buenas noches", "Buenas tardes"), correctOptionId: "l2q1-o0",
        explanation: {
          es: "«Buenos días» se usa a la mañana, «buenas tardes» a la tarde y «buenas noches» a la noche.",
          he: "‏«Buenos días» אומרים בבוקר, «buenas tardes» אחר הצהריים ו־«buenas noches» בערב ובלילה.",
        },
      },
      {
        id: "l2q2", type: "choice",
        prompt: {
          es: "Te vas de una reunión y vas a ver a tus amigos mañana. ¿Qué decís?",
          he: "אתם יוצאים ממפגש ותראו את החברים מחר. מה אומרים?",
        },
        options: opts("l2q2", "¡Hasta mañana!", "¡Buenos días!", "¡Bienvenido!"), correctOptionId: "l2q2-o0",
        explanation: { es: "«Hasta mañana» significa que se ven al día siguiente.", he: "‏«Hasta mañana» = נתראה מחר." },
      },
      {
        id: "l2q3", type: "fill",
        prompt: { es: "Completá el saludo.", he: "השלימו את הברכה." },
        sentence: "¡Hola! ¿Cómo ___?", accepted: ["estás", "andás"],
        explanation: {
          es: "Preguntamos «¿Cómo estás?». En Argentina también se dice «¿Cómo andás?».",
          he: "שואלים «¿Cómo estás?» (מה שלומך?). בארגנטינה אומרים גם «¿Cómo andás?».",
        },
      },
      {
        id: "l2q4", type: "listen",
        prompt: { es: "Escuchá y elegí qué significa.", he: "האזינו ובחרו מה המשמעות." },
        speak: "Chau, nos vemos.",
        options: opts("l2q4", "ביי, נתראה.", "שלום, נעים מאוד.", "תודה רבה."), correctOptionId: "l2q4-o0",
        explanation: {
          es: "«Chau» es la despedida más común en Argentina.",
          he: "‏«Chau» היא הדרך הנפוצה ביותר להיפרד בארגנטינה.",
        },
      },
      {
        id: "l2q5", type: "order",
        prompt: { es: "Ordená la respuesta a «¿Cómo estás?».", he: "סדרו את התשובה ל־«¿Cómo estás?»." },
        answer: "Muy bien gracias y vos",
        explanation: {
          es: "Respondemos «Muy bien, gracias. ¿Y vos?» para devolver la pregunta.",
          he: "עונים «Muy bien, gracias. ¿Y vos?» — טוב מאוד, תודה. ואת/ה?",
        },
      },
      {
        id: "l2q6", type: "match",
        prompt: { es: "Uní cada palabra con su traducción.", he: "התאימו כל מילה לתרגום שלה." },
        pairs: pairs("l2q6", ["hola", "שלום"], ["chau", "ביי"], ["gracias", "תודה"], ["por favor", "בבקשה"]),
        explanation: { es: "Estas cuatro palabras se usan todos los días.", he: "בארבע המילים האלה משתמשים כל יום." },
      },
    ]),
  },
  {
    id: "a1-s1-l3",
    weekId: "a1-s1",
    order: 2,
    title: { es: "Números y edad", he: "מספרים וגיל" },
    description: {
      es: "Contá del 1 al 100 y decí cuántos años tenés.",
      he: "סופרים מ־1 עד 100 ואומרים בני כמה אנחנו.",
    },
    quiz: quiz([
      {
        id: "l3q1", type: "match",
        prompt: { es: "Uní cada número con su cifra.", he: "התאימו כל מספר לספרה שלו." },
        pairs: pairs("l3q1", ["uno", "1"], ["cinco", "5"], ["diez", "10"], ["veinte", "20"]),
        explanation: { es: "Repasá los números de la lección.", he: "חזרו על המספרים מהשיעור." },
      },
      {
        id: "l3q2", type: "fill",
        prompt: { es: "Completá: tenés 25 años.", he: "השלימו: אתם בני 25." },
        sentence: "Yo ___ veinticinco años.", accepted: ["tengo"],
        explanation: {
          es: "La edad se dice con «tener»: «tengo 25 años». No se usa «ser».",
          he: "בספרדית אומרים גיל עם הפועל tener (יש לי): «tengo 25 años» — מילולית «יש לי 25 שנים».",
        },
      },
      {
        id: "l3q3", type: "translate",
        prompt: { es: "¿Cómo se dice «בן כמה אתה?»?", he: "איך אומרים «בן כמה אתה?»?" },
        options: opts("l3q3", "¿Cuántos años tenés?", "¿Cómo te llamás?", "¿Cuánto cuesta?"), correctOptionId: "l3q3-o0",
        explanation: {
          es: "Para preguntar la edad: «¿Cuántos años tenés?». «¿Cuánto cuesta?» pregunta un precio.",
          he: "שואלים גיל כך: «¿Cuántos años tenés?». ‏«¿Cuánto cuesta?» שואל על מחיר.",
        },
      },
      {
        id: "l3q4", type: "listen",
        prompt: { es: "Escuchá y elegí el número.", he: "האזינו ובחרו את המספר." },
        speak: "quince",
        options: opts("l3q4", "15", "50", "5"), correctOptionId: "l3q4-o0",
        explanation: {
          es: "«Quince» es 15. «Cincuenta» es 50 y «cinco» es 5.",
          he: "‏«Quince» = 15. ‏«Cincuenta» = 50 ו־«cinco» = 5.",
        },
      },
      {
        id: "l3q5", type: "choice",
        prompt: { es: "¿Qué número es «treinta y dos»?", he: "איזה מספר זה «treinta y dos»?" },
        options: opts("l3q5", "32", "23", "302"), correctOptionId: "l3q5-o0",
        explanation: {
          es: "«Treinta» es 30 y «dos» es 2: 30 + 2 = 32.",
          he: "‏«Treinta» = 30 ו־«dos» = 2, כלומר 32.",
        },
      },
      {
        id: "l3q6", type: "order",
        prompt: { es: "Ordená las palabras.", he: "סדרו את המילים." },
        answer: "Mi hermano tiene diez años",
        explanation: {
          es: "Con «mi hermano» el verbo va en tercera persona: «tiene».",
          he: "עם «mi hermano» (אחי) הפועל בגוף שלישי: «tiene».",
        },
      },
    ]),
  },
  {
    id: "a1-s2-l1",
    weekId: "a1-s2",
    order: 0,
    title: { es: "Pedir un café", he: "להזמין קפה" },
    description: {
      es: "Pedí algo para tomar con amabilidad y entendé las preguntas del mozo.",
      he: "מזמינים משהו לשתות בנימוס ומבינים את השאלות של המלצר.",
    },
    quiz: quiz([
      {
        id: "s2q1", type: "translate",
        prompt: { es: "¿Cómo se dice «אפשר קפה, בבקשה?»?", he: "איך אומרים «אפשר קפה, בבקשה?»?" },
        options: opts("s2q1", "¿Me das un café, por favor?", "¿Dónde está el café?", "Me gusta el café."), correctOptionId: "s2q1-o0",
        explanation: {
          es: "«¿Me das…?» es la forma más común de pedir algo en Argentina.",
          he: "‏«¿Me das...?» (תיתן לי...?) היא הדרך הנפוצה לבקש משהו בארגנטינה.",
        },
      },
      {
        id: "s2q2", type: "fill",
        prompt: { es: "Completá el pedido.", he: "השלימו את ההזמנה." },
        sentence: "Quiero un ___ con leche.", accepted: ["café"],
        explanation: { es: "«Café con leche»: café con leche, con tilde en la e.", he: "‏«café con leche» = קפה עם חלב. שימו לב לסימן מעל ה־e." },
      },
      {
        id: "s2q3", type: "choice",
        prompt: { es: "El mozo pregunta «¿Algo más?». ¿Qué significa?", he: "המלצר שואל «¿Algo más?». מה זה אומר?" },
        options: opts("s2q3", "עוד משהו?", "כמה זה עולה?", "מה שלומך?"), correctOptionId: "s2q3-o0",
        explanation: { es: "«¿Algo más?» significa si querés pedir otra cosa.", he: "‏«¿Algo más?» = עוד משהו?" },
      },
    ]),
  },
];
