import type { Locale } from "@/modules/i18n/config";

/**
 * Términos, privacidad y créditos. Describen lo que la academia hace de verdad con los datos.
 * Es un borrador para que lo revise un abogado (ver LEGAL_REVIEWED en version.ts).
 * {contact} se reemplaza por el correo de contacto (variable CONTACT_EMAIL).
 */
export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export interface LegalDocument {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export type LegalPage = "privacidad" | "terminos" | "creditos";

export const LEGAL: Record<LegalPage, Record<Locale, LegalDocument>> = {
  privacidad: {
    es: {
      title: "Política de privacidad",
      intro: "Esta página explica qué datos guarda la academia, para qué los usa y cómo podés descargarlos o borrarlos.",
      sections: [
        {
          title: "Qué datos guardamos",
          paragraphs: [
            "Tu nombre, tu correo y tu idioma preferido. La contraseña la administra Firebase (de Google): la academia nunca la ve.",
            "Tu aprendizaje: lecciones vistas, respuestas de las evaluaciones, conversaciones con los personajes del juego (el texto, con el tipo de error), tu personaje, tus puntos e insignias.",
            "Si usás la comunidad: tu nombre visible, tu presentación, tus publicaciones, comentarios, invitaciones y mensajes privados, y los reportes que hagas.",
            "Si reservás videollamadas: los horarios, lo que quisiste practicar, la zona horaria y las observaciones del profesor.",
            "Tu plan, los pedidos de plan y los certificados emitidos.",
          ],
        },
        {
          title: "Tu voz",
          paragraphs: [
            "Cuando hablás con el micrófono, el audio se usa solo para transcribirlo y no se guarda. Guardamos el texto que se entendió y qué tan claro se escuchó, para mostrárselo a tu profesor.",
          ],
        },
        {
          title: "Para qué los usamos",
          paragraphs: [
            "Para darte el servicio: mostrarte tu progreso, adaptar las actividades a lo que más te cuesta, preparar las llamadas con tu profesor y mandarte los avisos que elijas.",
            "No vendemos tus datos, no mostramos publicidad y no usamos herramientas de seguimiento de terceros.",
          ],
        },
        {
          title: "Quién más los procesa",
          paragraphs: [
            "Firebase (Google) guarda la base de datos y las cuentas. Vercel aloja el sitio. Cloudflare guarda los videos de las lecciones. Resend envía los correos de aviso.",
            "Las videollamadas se hacen en Google Meet o Zoom, con sus propias políticas de privacidad.",
            "Los pagos, cuando se conecte un servicio de pagos, los procesa ese servicio: la academia nunca guarda datos de tarjetas.",
          ],
        },
        {
          title: "Cookies",
          paragraphs: [
            "Usamos tres cookies necesarias: la sesión (para que no tengas que ingresar en cada página), el idioma y tu zona horaria (para mostrar los horarios de las llamadas en tu hora). No usamos cookies de publicidad ni de análisis.",
          ],
        },
        {
          title: "Tus derechos",
          paragraphs: [
            "Desde Mi perfil podés descargar todos tus datos y borrar tu cuenta. Al borrarla se eliminan tus datos personales, tu progreso, tus publicaciones y tus mensajes.",
            "Para cualquier consulta sobre tus datos, escribinos a {contact}.",
          ],
        },
        {
          title: "Edad",
          paragraphs: ["La comunidad (la plaza, las invitaciones y los mensajes privados) es solo para mayores de 18 años."],
        },
      ],
    },
    he: {
      title: "מדיניות פרטיות",
      intro: "בעמוד הזה מוסבר אילו נתונים האקדמיה שומרת, למה היא משתמשת בהם ואיך אפשר להוריד או למחוק אותם.",
      sections: [
        {
          title: "אילו נתונים אנחנו שומרים",
          paragraphs: [
            "השם, המייל והשפה המועדפת שלכם. את הסיסמה מנהל Firebase (של Google): האקדמיה אף פעם לא רואה אותה.",
            "הלמידה שלכם: שיעורים שצפיתם בהם, תשובות במבחנים, שיחות עם הדמויות במשחק (הטקסט, עם סוג הטעות), הדמות שלכם, הנקודות והתגים.",
            "אם אתם משתמשים בקהילה: השם שמוצג, התיאור, הפרסומים, התגובות, ההזמנות וההודעות הפרטיות, והדיווחים ששלחתם.",
            "אם אתם מזמינים שיחות וידאו: המועדים, מה רציתם לתרגל, אזור הזמן וההערות של המורה.",
            "התוכנית שלכם, הבקשות לתוכניות והתעודות שהונפקו.",
          ],
        },
        {
          title: "הקול שלכם",
          paragraphs: [
            "כשמדברים במיקרופון, ההקלטה משמשת רק לתמלול ולא נשמרת. אנחנו שומרים את הטקסט שהובן ועד כמה הוא נשמע ברור, כדי להראות אותו למורה.",
          ],
        },
        {
          title: "למה אנחנו משתמשים בהם",
          paragraphs: [
            "כדי לתת לכם את השירות: להראות את ההתקדמות, להתאים את הפעילויות למה שהכי קשה לכם, להכין את השיחות עם המורה ולשלוח את ההתראות שבחרתם.",
            "אנחנו לא מוכרים את הנתונים שלכם, לא מציגים פרסומות ולא משתמשים בכלי מעקב של צד שלישי.",
          ],
        },
        {
          title: "מי עוד מעבד אותם",
          paragraphs: [
            "Firebase (של Google) שומר את מסד הנתונים והחשבונות. Vercel מארח את האתר. Cloudflare שומר את סרטוני השיעורים. Resend שולח את מיילי ההתראות.",
            "שיחות הווידאו מתקיימות ב-Google Meet או ב-Zoom, לפי מדיניות הפרטיות שלהם.",
            "את התשלומים, כשיחובר שירות תשלומים, יעבד אותו שירות: האקדמיה אף פעם לא שומרת פרטי כרטיסי אשראי.",
          ],
        },
        {
          title: "עוגיות",
          paragraphs: [
            "אנחנו משתמשים בשלוש עוגיות הכרחיות: החיבור (כדי שלא תצטרכו להתחבר בכל עמוד), השפה ואזור הזמן (כדי להציג את שעות השיחות לפי השעה שלכם). אין עוגיות פרסום או ניתוח.",
          ],
        },
        {
          title: "הזכויות שלכם",
          paragraphs: [
            "בעמוד הפרופיל אפשר להוריד את כל הנתונים שלכם ולמחוק את החשבון. במחיקה נמחקים הנתונים האישיים, ההתקדמות, הפרסומים וההודעות.",
            "לכל שאלה על הנתונים שלכם, כתבו לנו ל-{contact}.",
          ],
        },
        {
          title: "גיל",
          paragraphs: ["הקהילה (הכיכר, ההזמנות וההודעות הפרטיות) מיועדת רק לבני 18 ומעלה."],
        },
      ],
    },
  },
  terminos: {
    es: {
      title: "Términos y condiciones",
      intro: "Estas son las reglas para usar la academia. Al crear tu cuenta las aceptás.",
      sections: [
        {
          title: "El servicio",
          paragraphs: [
            "La academia ofrece cursos de español, un juego educativo con personajes, una comunidad de práctica y videollamadas con profesores, según el plan de cada persona.",
            "Los personajes con inteligencia artificial pueden equivocarse. Las correcciones son una ayuda para practicar, no reemplazan a un profesor.",
          ],
        },
        {
          title: "Tu cuenta",
          paragraphs: [
            "Sos responsable de tu contraseña y de lo que se haga con tu cuenta. Avisanos si creés que alguien entró sin permiso.",
            "Podemos suspender una cuenta que no respete estas reglas o las de la comunidad.",
          ],
        },
        {
          title: "La comunidad",
          paragraphs: [
            "Solo para mayores de 18 años. Respeto siempre, nada de publicidad, enlaces ni datos de contacto en lo público. Los moderadores pueden ocultar contenido y limitar cuentas.",
          ],
        },
        {
          title: "Planes y pagos",
          paragraphs: [
            "Los nombres, precios y beneficios de cada plan son los que se muestran en el sitio en el momento de pedirlo.",
            "Por ahora los planes pagos se coordinan directamente con la academia y se activan cuando se confirma el pago. Las condiciones de cancelación y reembolso se informan al coordinar el pago.",
          ],
        },
        {
          title: "Videollamadas",
          paragraphs: [
            "Se pueden cancelar o cambiar hasta las horas antes que indica el sitio. Una llamada a la que no te conectes cuenta como hecha.",
          ],
        },
        {
          title: "Certificados",
          paragraphs: [
            "Los certificados acreditan que completaste un curso de la academia. No son títulos oficiales ni acreditaciones de organismos externos.",
          ],
        },
        {
          title: "Contenido",
          paragraphs: [
            "Los cursos, videos, personajes y el juego pertenecen a la academia: no se pueden copiar ni compartir. Lo que publicás en la comunidad sigue siendo tuyo; nos permitís mostrarlo dentro de la academia mientras no lo borres.",
          ],
        },
        {
          title: "Cambios y contacto",
          paragraphs: [
            "Si cambiamos estos términos, te avisamos en el sitio. Para cualquier consulta: {contact}.",
          ],
        },
      ],
    },
    he: {
      title: "תנאי שימוש",
      intro: "אלה הכללים לשימוש באקדמיה. ביצירת החשבון אתם מסכימים להם.",
      sections: [
        {
          title: "השירות",
          paragraphs: [
            "האקדמיה מציעה קורסים בספרדית, משחק לימודי עם דמויות, קהילת תרגול ושיחות וידאו עם מורים, לפי התוכנית של כל אחד.",
            "הדמויות עם הבינה המלאכותית עלולות לטעות. התיקונים הם עזרה לתרגול ולא מחליפים מורה.",
          ],
        },
        {
          title: "החשבון שלכם",
          paragraphs: [
            "אתם אחראים לסיסמה ולמה שנעשה בחשבון. ספרו לנו אם אתם חושבים שמישהו נכנס בלי רשות.",
            "אנחנו יכולים להשעות חשבון שלא מכבד את הכללים האלה או את כללי הקהילה.",
          ],
        },
        {
          title: "הקהילה",
          paragraphs: [
            "רק לבני 18 ומעלה. תמיד בכבוד, בלי פרסומות, קישורים או פרטי קשר במקום ציבורי. מנהלי התוכן יכולים להסתיר תוכן ולהגביל חשבונות.",
          ],
        },
        {
          title: "תוכניות ותשלומים",
          paragraphs: [
            "השמות, המחירים והיתרונות של כל תוכנית הם אלה שמוצגים באתר ברגע הבקשה.",
            "בינתיים התוכניות בתשלום מתואמות ישירות עם האקדמיה ומופעלות אחרי אישור התשלום. תנאי הביטול וההחזר נמסרים בזמן תיאום התשלום.",
          ],
        },
        {
          title: "שיחות וידאו",
          paragraphs: [
            "אפשר לבטל או לשנות עד מספר השעות לפני השיחה שמופיע באתר. שיחה שלא התחברתם אליה נחשבת כאילו התקיימה.",
          ],
        },
        {
          title: "תעודות",
          paragraphs: [
            "התעודות מאשרות שסיימתם קורס של האקדמיה. הן אינן תארים רשמיים או הסמכות של גופים חיצוניים.",
          ],
        },
        {
          title: "תוכן",
          paragraphs: [
            "הקורסים, הסרטונים, הדמויות והמשחק שייכים לאקדמיה: אסור להעתיק או לשתף אותם. מה שאתם מפרסמים בקהילה נשאר שלכם; אתם מרשים לנו להציג אותו בתוך האקדמיה כל עוד לא מחקתם אותו.",
          ],
        },
        {
          title: "שינויים ויצירת קשר",
          paragraphs: ["אם נשנה את התנאים, נודיע לכם באתר. לכל שאלה: {contact}."],
        },
      ],
    },
  },
  creditos: {
    es: {
      title: "Créditos",
      intro: "La academia usa herramientas y recursos de otras personas. Gracias.",
      sections: [
        {
          title: "Voz de los personajes",
          paragraphs: [
            "Voz «es_AR-daniela-high» del proyecto Piper (Rhasspy), con licencia Creative Commons Atribución-CompartirIgual 4.0 (CC BY-SA 4.0).",
          ],
        },
        {
          title: "Inteligencia artificial y voz",
          paragraphs: [
            "Reconocimiento de voz con whisper.cpp (licencia MIT), basado en el modelo Whisper de OpenAI (licencia MIT).",
            "Conversaciones de los personajes con el modelo Gemma de Google, según sus términos de uso.",
          ],
        },
        {
          title: "Juego y sitio",
          paragraphs: [
            "Personajes y edificios 3D de Kenney (www.kenney.nl): Mini Characters y City Kit, con licencia de dominio público CC0.",
            "La ciudad se dibuja con three.js y React Three Fiber (licencia MIT). El sitio está hecho con Next.js y React (licencia MIT).",
          ],
        },
      ],
    },
    he: {
      title: "קרדיטים",
      intro: "האקדמיה משתמשת בכלים ובמשאבים של אנשים אחרים. תודה.",
      sections: [
        {
          title: "הקול של הדמויות",
          paragraphs: [
            "הקול «es_AR-daniela-high» מפרויקט Piper (Rhasspy), ברישיון Creative Commons ייחוס-שיתוף זהה 4.0 (CC BY-SA 4.0).",
          ],
        },
        {
          title: "בינה מלאכותית וקול",
          paragraphs: [
            "זיהוי דיבור עם whisper.cpp (רישיון MIT), המבוסס על מודל Whisper של OpenAI (רישיון MIT).",
            "שיחות הדמויות עם מודל Gemma של Google, לפי תנאי השימוש שלו.",
          ],
        },
        {
          title: "המשחק והאתר",
          paragraphs: [
            "הדמויות והבניינים בתלת־ממד של Kenney (www.kenney.nl): Mini Characters ו-City Kit, ברישיון נחלת הכלל CC0.",
            "העיר מצוירת עם three.js ו-React Three Fiber (רישיון MIT). האתר בנוי עם Next.js ו-React (רישיון MIT).",
          ],
        },
      ],
    },
  },
};
