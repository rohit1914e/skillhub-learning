import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { certificateUrl, findCertificate } from "@/lib/certificates";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { formatDate, plural } from "@/lib/format";

/** The standard PDF fonts only cover Latin-1; anything else is transliterated or dropped. */
function latin1(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "");
}

/** A printable A4 landscape PDF of a certificate, generated on request. */
export async function GET(_request: Request, ctx: RouteContext<"/certificates/[code]/pdf">) {
  const cert = await findCertificate((await ctx.params).code);
  if (!cert) return new Response("Certificate not found", { status: 404 });
  if (!(await rateLimit(`cert-pdf:${await clientIp()}`, 60, 600))) return new Response("Too many requests", { status: 429 });

  const pdf = await PDFDocument.create();
  pdf.setTitle(latin1(`${cert.studentName}: ${cert.courseTitle}`));
  pdf.setAuthor("SkillHub");
  pdf.setSubject(`Certificate ${cert.code}`);
  const page = pdf.addPage([841.89, 595.28]);
  const { width, height } = page.getSize();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.114, 0.129, 0.259);
  const soft = rgb(0.353, 0.373, 0.525);

  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.969, 0.957, 0.925) });
  page.drawRectangle({ x: 24, y: 24, width: width - 48, height: height - 48, borderColor: rgb(0.79, 0.76, 0.9), borderWidth: 1.5 });
  // The path, with every stop complete and the last one marked.
  page.drawLine({ start: { x: 60, y: height - 70 }, end: { x: width - 60, y: height - 70 }, thickness: 2, color: rgb(0.79, 0.76, 0.9) });
  for (let i = 0; i < 7; i++) {
    page.drawCircle({ x: 60 + (i * (width - 120)) / 6, y: height - 70, size: 5, color: i === 6 ? rgb(0.88, 0.36, 0.54) : rgb(0.25, 0.66, 0.45) });
  }

  const fit = (text: string, font: typeof serif, max: number, start: number) => {
    let size = start;
    while (size > 12 && font.widthOfTextAtSize(text, size) > max) size -= 1;
    return size;
  };
  const left = 60;
  const maxW = width - 120;
  page.drawText("SkillHub", { x: left, y: height - 112, size: 18, font: bold, color: ink });
  page.drawText("Certificate of completion", { x: left, y: height - 190, size: 14, font: sans, color: soft });
  const name = latin1(cert.studentName);
  page.drawText(name, { x: left, y: height - 250, size: fit(name, serif, maxW, 48), font: serif, color: ink });
  page.drawText("completed every required lesson and passed every quiz of", { x: left, y: height - 290, size: 14, font: sans, color: soft });
  const title = latin1(cert.courseTitle);
  page.drawText(title, { x: left, y: height - 330, size: fit(title, bold, maxW, 28), font: bold, color: ink });
  page.drawText(latin1(`taught by ${cert.instructorName}, ${plural(cert.lessonCount, "required lesson")}`), { x: left, y: height - 358, size: 12, font: sans, color: soft });

  page.drawText("Issued", { x: left, y: 92, size: 10, font: sans, color: soft });
  page.drawText(formatDate(cert.issuedAt), { x: left, y: 74, size: 13, font: bold, color: ink });
  const url = certificateUrl(cert.code);
  const urlSize = fit(url, sans, 420, 11);
  page.drawText("Verify at", { x: width - 60 - sans.widthOfTextAtSize("Verify at", 10), y: 92, size: 10, font: sans, color: soft });
  page.drawText(url, { x: width - 60 - sans.widthOfTextAtSize(url, urlSize), y: 74, size: urlSize, font: sans, color: ink });
  page.drawText(`Code ${cert.code}`, { x: width - 60 - bold.widthOfTextAtSize(`Code ${cert.code}`, 11), y: 56, size: 11, font: bold, color: ink });

  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="skillhub-certificate-${cert.code}.pdf"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
