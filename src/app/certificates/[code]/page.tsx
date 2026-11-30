import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Download } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { certificateUrl, findCertificate } from "@/lib/certificates";
import { Brand, BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { formatDate, plural } from "@/lib/format";
import { PrintButton } from "./print-button";

export async function generateMetadata({ params }: PageProps<"/certificates/[code]">): Promise<Metadata> {
  const cert = await findCertificate((await params).code);
  if (!cert) return { title: "Certificate not found", robots: { index: false } };
  return {
    title: `${cert.studentName}: ${cert.courseTitle}`,
    description: `Certificate of completion issued by SkillHub on ${formatDate(cert.issuedAt)}. Verification code ${cert.code}.`,
    robots: { index: false },
  };
}

/** Public verification page. Anyone with the code can confirm the certificate is genuine. */
export default async function CertificatePage({ params }: PageProps<"/certificates/[code]">) {
  const cert = await findCertificate((await params).code);
  if (!cert) notFound();
  const viewer = await getCurrentUser();
  const isOwner = viewer?.id === cert.enrollment.userId;
  const url = certificateUrl(cert.code);

  return (
    <main className="ruled min-h-dvh px-4 py-8 sm:px-6 print:bg-white print:p-0">
      <div className="no-print mx-auto flex max-w-5xl flex-wrap items-center gap-3">
        <Brand />
        <div className="ml-auto flex flex-wrap gap-2">
          <PrintButton />
          <Button asChild variant="outline">
            <a href={`/certificates/${cert.code}/pdf`} download>
              <Download aria-hidden="true" /> Download PDF
            </a>
          </Button>
        </div>
      </div>

      <section
        className="no-print mx-auto mt-6 flex max-w-5xl items-start gap-3 rounded-xl border border-sage/40 bg-sage/10 p-4 text-sm"
        aria-label="Verification"
      >
        <BadgeCheck className="mt-0.5 size-5 shrink-0 text-sage" aria-hidden="true" />
        <p>
          <span className="font-semibold text-sage">Verified.</span> SkillHub issued certificate <span className="font-mono">{cert.code}</span> to {cert.studentName} on{" "}
          {formatDate(cert.issuedAt)}, after every required lesson of the course was completed and every quiz passed.
          {isOwner && " Share this page's link with anyone who needs to check it."}
        </p>
      </section>

      <article
        aria-label="Certificate of completion"
        className="certificate mx-auto mt-6 aspect-[297/210] w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-[#f7f4ec] text-[#1d2142] shadow-2xl print:mt-0 print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        <div className="relative flex h-full flex-col justify-between p-[5%]">
          <svg viewBox="0 0 1000 40" className="absolute inset-x-[5%] top-[4%] w-[90%]" aria-hidden="true">
            <path d="M0 20 C 120 20, 160 4, 280 8 S 460 36, 600 28 S 860 6, 1000 16" fill="none" stroke="#c9c2e6" strokeWidth="2" />
            {[0, 140, 280, 440, 600, 760, 1000].map((x, i) => (
              <circle key={x} cx={x === 1000 ? 994 : x === 0 ? 6 : x} cy={[20, 10, 8, 24, 28, 14, 16][i]} r="5" fill={i === 6 ? "#e05d8a" : "#3fa874"} />
            ))}
          </svg>
          <div className="mt-[4%] flex items-center gap-2">
            <BrandMark className="size-[clamp(1.25rem,3vw,2.25rem)]" />
            <span className="font-heading text-[clamp(0.9rem,2vw,1.5rem)] font-semibold">SkillHub</span>
          </div>
          <div>
            <p className="text-[clamp(0.75rem,1.6vw,1.15rem)] text-[#5a5f86]">Certificate of completion</p>
            <p className="mt-[1.5%] font-serif text-[clamp(1.6rem,5.2vw,4rem)] leading-tight">{cert.studentName}</p>
            <p className="mt-[2%] max-w-[46ch] text-[clamp(0.8rem,1.7vw,1.2rem)] text-[#3a3f66]">
              completed every required lesson and passed every quiz of
            </p>
            <p className="mt-[1%] font-heading text-[clamp(1.1rem,3vw,2.3rem)] font-semibold leading-tight">{cert.courseTitle}</p>
            <p className="mt-[1%] text-[clamp(0.75rem,1.5vw,1.05rem)] text-[#5a5f86]">
              taught by {cert.instructorName}, {plural(cert.lessonCount, "required lesson")}
            </p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4 text-[clamp(0.65rem,1.3vw,0.95rem)]">
            <div>
              <p className="text-[#5a5f86]">Issued</p>
              <p className="font-semibold">{formatDate(cert.issuedAt)}</p>
            </div>
            <div className="text-right">
              <p className="text-[#5a5f86]">Verify at</p>
              <p className="font-mono font-semibold break-all">{url}</p>
            </div>
          </div>
        </div>
      </article>

      <p className="no-print mx-auto mt-6 max-w-5xl text-sm text-muted-foreground">
        {cert.enrollment.course.status === "PUBLISHED" ? (
          <>
            See the course:{" "}
            <Link href={`/courses/${cert.enrollment.course.slug}`} className="text-rose hover:underline">
              {cert.courseTitle}
            </Link>
            .{" "}
          </>
        ) : null}
        The certificate records the course and names as they were when it was issued.
      </p>
    </main>
  );
}
