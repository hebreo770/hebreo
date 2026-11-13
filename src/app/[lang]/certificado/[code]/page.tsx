import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand";
import { PrintButton } from "@/components/PrintButton";
import { getCertificateByCode } from "@/modules/certificates/service";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";

export const metadata: Metadata = { robots: { index: false } };

/** Certificado público y verificable: cualquiera con el código puede comprobar que es auténtico. */
export default async function CertificatePage({ params }: PageProps<"/[lang]/certificado/[code]">) {
  const locale = await localeFrom(params);
  const { code } = await params;
  const certificate = await getCertificateByCode(decodeURIComponent(code).toUpperCase());
  if (!certificate) notFound();
  const t = await getTranslator(locale);
  const date = certificate.issuedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(certificate.issuedAt)) : "";
  const valid = certificate.status === "valid";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 md:p-8 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className={`rounded-full px-4 py-2 font-semibold ${valid ? "bg-sea/15 text-sea-deep" : "bg-danger/10 text-danger-deep"}`} data-testid="certificate-status">
          {valid ? `✓ ${t("certificate.valid")}` : t("certificate.revoked")}
        </p>
        {valid && <PrintButton label={t("certificate.download")} />}
      </div>

      <article
        className="relative overflow-hidden rounded-3xl border-[10px] border-double border-ink bg-white p-8 text-center shadow-card md:p-14 print:rounded-none print:shadow-none"
        data-testid="certificate"
        aria-label={t("certificate.title")}
      >
        {!valid && (
          <p className="absolute inset-0 flex items-center justify-center font-display text-6xl text-danger/30 -rotate-12" aria-hidden="true">
            {t("certificate.revoked")}
          </p>
        )}
        <div className="flex justify-center"><Logo locale={locale} name={t("brand.name")} className="h-14 w-auto" /></div>
        <p className="mt-8 text-sm font-semibold tracking-[0.3em] text-stamp uppercase">{t("certificate.title")}</p>
        <p className="mt-6 text-lg text-ink-soft">{t("certificate.certifies")}</p>
        <h1 className="mt-2 font-display text-4xl md:text-5xl" data-testid="certificate-name">{certificate.studentName}</h1>
        <p className="mt-6 text-lg text-ink-soft">{t("certificate.completed")}</p>
        <p className="mt-2 font-display text-3xl">{certificate.courseTitle[locale]}</p>
        <p className="mt-2 text-xl">{t("certificate.level", { level: certificate.level })}</p>
        {certificate.average !== null && <p className="mt-1 text-ink-soft">{t("certificate.average", { percent: certificate.average })}</p>}

        <div className="mt-10 grid gap-4 border-t border-line pt-6 text-sm sm:grid-cols-2">
          <p><span className="block text-ink-soft">{t("certificate.date")}</span><strong>{date}</strong></p>
          <p><span className="block text-ink-soft">{t("certificate.code")}</span><strong dir="ltr">{certificate.code}</strong></p>
        </div>
        <p className="mt-6 text-xs text-ink-soft">{t("certificate.disclaimer")}</p>
      </article>

      <p className="text-center text-sm text-ink-soft print:hidden">
        {t("certificate.verifyText")}{" "}
        <Link href={`/${locale}`} className="font-semibold text-sea underline underline-offset-4">{t("brand.name")}</Link>
      </p>
    </main>
  );
}
