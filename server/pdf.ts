import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { chromium } from 'playwright-core';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { CertificateRecord, ExamLessonContent, Language, LessonContent } from '../src/types/hub';

const CHROMIUM_CANDIDATES = [
  process.env.CHROMIUM_PATH,
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].filter(Boolean) as string[];

function findChromiumPath(): string | null {
  for (const p of CHROMIUM_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function wrapBidiText(text: string): string {
  const escaped = escapeHtml(text);
  if (hasRtlScript(text)) {
    return `<span dir="auto" style="unicode-bidi: isolate; font-family: 'Noto Naskh Arabic', 'Noto Nastaliq Urdu', 'Noto Sans Arabic', sans-serif;">${escaped}</span>`;
  }
  return escaped;
}

const MULTILINGUAL_FONT_CSS = `
  * { box-sizing: border-box; }
  body {
    font-family: 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Gujarati', 'Noto Sans Bengali', 'Noto Sans Gurmukhi', 'Noto Naskh Arabic', 'Noto Nastaliq Urdu', 'Unifont-JP', 'Liberation Sans', sans-serif;
    color: #0F172A;
    margin: 0;
    padding: 0;
    line-height: 1.6;
  }
`;

export async function generateLessonPdf(params: {
  lesson: LessonContent;
  courseTitle: string;
  mode: 'notes' | 'slides';
  uiLang: Language;
  isRtlCourse?: boolean;
}): Promise<Buffer> {
  const { lesson, courseTitle, mode, uiLang, isRtlCourse } = params;
  const appLabel = uiLang === 'ml' ? 'Digital Learning Hub · ഡിജിറ്റൽ ലേണിംഗ് ഹബ്' : 'Digital Learning Hub';

  const execPath = findChromiumPath();
  if (execPath) {
    const browser = await chromium.launch({
      executablePath: execPath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    try {
      const page = await browser.newPage();

      let bodyHtml = '';
      if (mode === 'notes') {
        bodyHtml = `
          <div style="padding: 28px 34px;">
            <header style="border-bottom: 2px solid #1E3A8A; padding-bottom: 12px; margin-bottom: 20px; display:flex; justify-content:space-between; align-items:flex-end;">
              <div>
                <div style="font-size: 11px; font-weight: 700; color: #0D9488; letter-spacing: 0.04em;">${escapeHtml(appLabel)}</div>
                <div style="font-size: 13px; color: #475569; margin-top: 2px;">${wrapBidiText(courseTitle)} · ${escapeHtml(lesson.level.toUpperCase())}</div>
                <h1 style="font-size: 22px; color: #1E3A8A; margin: 6px 0 0 0;">${wrapBidiText(lesson.title)}</h1>
              </div>
              <div style="font-size: 11px; color: #64748B;">Module ${lesson.moduleIndex} · Lesson ${lesson.lessonIndex}</div>
            </header>

            <section style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:14px 18px; margin-bottom:18px;">
              <h2 style="font-size:14px; color:#1E3A8A; margin:0 0 8px 0;">${uiLang === 'ml' ? 'പഠന ലക്ഷ്യങ്ങൾ (Learning Goals)' : 'Learning Goals'}</h2>
              <ul style="margin:0; padding-left:18px;">
                ${lesson.learningGoals.map((g) => `<li style="margin-bottom:4px;">${wrapBidiText(g)}</li>`).join('')}
              </ul>
            </section>

            ${lesson.sections
              .map(
                (sec, idx) => `
              <section style="margin-bottom:18px; page-break-inside: avoid;">
                <h2 style="font-size:16px; color:#0F172A; margin:0 0 6px 0;">${idx + 1}. ${wrapBidiText(sec.heading)}</h2>
                <p style="margin:0 0 8px 0; font-size:13.5px;">${wrapBidiText(sec.explanation)}</p>
                <div style="background:#F0FDFA; border:1px solid #CCFBF1; border-radius:8px; padding:10px 12px; margin-bottom:8px; font-size:13px;">
                  <strong>${uiLang === 'ml' ? 'ഉദാഹരണം:' : 'Example:'}</strong> ${wrapBidiText(sec.example)}
                </div>
                ${
                  sec.steps?.length
                    ? `<ol style="margin:0; padding-left:20px; font-size:13px;">${sec.steps
                        .map((st) => `<li style="margin-bottom:3px;">${wrapBidiText(st)}</li>`)
                        .join('')}</ol>`
                    : ''
                }
              </section>
            `
              )
              .join('')}

            ${
              lesson.languageItems && lesson.languageItems.length > 0
                ? `
              <section style="margin-bottom:18px; page-break-inside: avoid;">
                <h2 style="font-size:15px; color:#1E3A8A; margin:0 0 8px 0;">${uiLang === 'ml' ? 'ലിപി, ഉച്ചാരണം, അർത്ഥം' : 'Script, Pronunciation & Meaning'}</h2>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                  <thead>
                    <tr style="background:#1E3A8A; color:#FFF;">
                      <th style="text-align:left; padding:8px; border:1px solid #CBD5E1;">Script</th>
                      <th style="text-align:left; padding:8px; border:1px solid #CBD5E1;">Pronunciation</th>
                      <th style="text-align:left; padding:8px; border:1px solid #CBD5E1;">Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lesson.languageItems
                      .map(
                        (item) => `
                      <tr>
                        <td dir="${isRtlCourse || hasRtlScript(item.script) ? 'rtl' : 'ltr'}" style="padding:8px; border:1px solid #CBD5E1; font-size:16px; font-weight:600;">${wrapBidiText(item.script)}</td>
                        <td style="padding:8px; border:1px solid #CBD5E1;">${escapeHtml(item.pronunciation)}</td>
                        <td style="padding:8px; border:1px solid #CBD5E1;">${wrapBidiText(item.meaning)}</td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </section>
            `
                : ''
            }

            ${
              lesson.diagramOrTable
                ? `
              <section style="margin-bottom:18px; page-break-inside: avoid;">
                <h2 style="font-size:15px; color:#1E3A8A; margin:0 0 8px 0;">${wrapBidiText(lesson.diagramOrTable.caption)}</h2>
                <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
                  <thead>
                    <tr style="background:#0D9488; color:#FFF;">
                      ${lesson.diagramOrTable.headers.map((h) => `<th style="text-align:left; padding:7px; border:1px solid #CBD5E1;">${wrapBidiText(h)}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${lesson.diagramOrTable.rows
                      .map(
                        (row) => `<tr>${row.map((cell) => `<td style="padding:7px; border:1px solid #CBD5E1;">${wrapBidiText(cell)}</td>`).join('')}</tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </section>
            `
                : ''
            }

            ${
              lesson.difficultWords && lesson.difficultWords.length > 0
                ? `
              <section style="margin-bottom:18px; page-break-inside: avoid;">
                <h2 style="font-size:15px; color:#1E3A8A; margin:0 0 8px 0;">${uiLang === 'ml' ? 'പ്രധാന പദങ്ങളും സൂത്രവാക്യങ്ങളും (Key Terms & Formulas)' : 'Key Terms & Formulas'}</h2>
                <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
                  <tbody>
                    ${lesson.difficultWords
                      .map(
                        (dw) => `
                      <tr>
                        <td style="padding:7px; border:1px solid #CBD5E1; font-weight:700; width:34%; color:#1E3A8A;">${wrapBidiText(dw.word)}</td>
                        <td style="padding:7px; border:1px solid #CBD5E1;">${wrapBidiText(dw.meaning)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </section>
            `
                : ''
            }

            <section style="margin-bottom:16px; page-break-inside: avoid;">
              <h2 style="font-size:15px; color:#1E3A8A; margin:0 0 6px 0;">${uiLang === 'ml' ? 'പ്രധാന ആശയങ്ങൾ (Key Points)' : 'Key Points Summary'}</h2>
              <ul style="margin:0; padding-left:18px; font-size:13px;">
                ${lesson.keyPoints.map((k) => `<li style="margin-bottom:4px;">${wrapBidiText(k)}</li>`).join('')}
              </ul>
            </section>

            <section style="background:#FFF7ED; border:1px solid #FED7AA; border-radius:8px; padding:12px 16px; page-break-inside: avoid;">
              <h2 style="font-size:14px; color:#9A3412; margin:0 0 4px 0;">${uiLang === 'ml' ? 'പരിശീലന പ്രവർത്തനം' : 'Practice Activity'}</h2>
              <p style="margin:0; font-size:13px;">${wrapBidiText(lesson.practiceActivity)}</p>
            </section>

            <footer style="margin-top:24px; border-top:1px solid #E2E8F0; padding-top:8px; font-size:10.5px; color:#64748B; display:flex; justify-content:space-between;">
              <span>Digital Learning Hub · Founder: Muhammad Zakariya</span>
              <span>AI-generated study notes. It may contain mistakes.</span>
            </footer>
          </div>
        `;
      } else {
        // Slides PDF: one clean slide per section/summary
        const slides: { title: string; bullets: string[]; extra?: string }[] = [
          {
            title: lesson.title,
            bullets: lesson.learningGoals,
            extra: `${courseTitle} · Module ${lesson.moduleIndex}, Lesson ${lesson.lessonIndex}`,
          },
          ...lesson.sections.map((s) => ({
            title: s.heading,
            bullets: [s.explanation, ...(s.steps || []).slice(0, 3)],
            extra: s.example,
          })),
          ...(lesson.languageItems && lesson.languageItems.length > 0
            ? [
                {
                  title: uiLang === 'ml' ? 'പ്രധാന വാക്കുകളും ഉച്ചാരണവും' : 'Script & Pronunciation',
                  bullets: lesson.languageItems.slice(0, 8).map(
                    (it) => `${it.script} (${it.pronunciation}) — ${it.meaning}`
                  ),
                },
              ]
            : []),
          ...(lesson.difficultWords && lesson.difficultWords.length > 0
            ? [
                {
                  title: uiLang === 'ml' ? 'പ്രധാന പദങ്ങൾ (Key Terms)' : 'Key Terms & Formulas',
                  bullets: lesson.difficultWords.slice(0, 8).map((dw) => `${dw.word}: ${dw.meaning}`),
                },
              ]
            : []),
          {
            title: uiLang === 'ml' ? 'പ്രധാന ആശയങ്ങളും പരിശീലനവും' : 'Summary & Practice',
            bullets: [...lesson.keyPoints, lesson.practiceActivity],
          },
        ];

        bodyHtml = slides
          .map(
            (sl, idx) => `
          <div style="width:100%; min-height: 520px; padding:36px 44px; page-break-after: always; display:flex; flex-direction:column; justify-content:space-between; background: linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%); border-bottom: 4px solid #1E3A8A;">
            <div>
              <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:600; color:#0D9488; margin-bottom:14px;">
                <span>${escapeHtml(appLabel)} · ${wrapBidiText(courseTitle)}</span>
                <span>Slide ${idx + 1} / ${slides.length}</span>
              </div>
              <h1 style="font-size:26px; color:#1E3A8A; margin:0 0 18px 0;">${wrapBidiText(sl.title)}</h1>
              <ul style="font-size:16px; line-height:1.7; padding-left:22px; margin:0;">
                ${sl.bullets.map((b) => `<li style="margin-bottom:10px;">${wrapBidiText(b)}</li>`).join('')}
              </ul>
              ${
                sl.extra
                  ? `<div style="margin-top:18px; padding:12px 16px; background:#FFFFFF; border:1px solid #CBD5E1; border-radius:10px; font-size:14px; color:#334155;">${wrapBidiText(sl.extra)}</div>`
                  : ''
              }
            </div>
            <div style="font-size:11px; color:#64748B; display:flex; justify-content:space-between; border-top:1px solid #CBD5E1; padding-top:10px;">
              <span>${wrapBidiText(lesson.title)}</span>
              <span>Founder: Muhammad Zakariya</span>
            </div>
          </div>
        `
          )
          .join('');
      }

      await page.setContent(`<!doctype html><html><head><meta charset="utf-8" /><style>${MULTILINGUAL_FONT_CSS}</style></head><body>${bodyHtml}</body></html>`, {
        waitUntil: 'load',
      });

      const pdfBuffer = await page.pdf({
        format: mode === 'slides' ? 'A4' : 'A4',
        landscape: mode === 'slides',
        printBackground: true,
        margin: mode === 'slides' ? { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' } : { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' },
      });
      return Buffer.from(pdfBuffer);
    } finally {
      await browser.close();
    }
  }

  // Fallback pure-JS PDF if Chromium is unavailable
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const page = pdfDoc.addPage([595, 842]);
  page.drawText('Digital Learning Hub', { x: 40, y: 790, size: 18, font, color: rgb(0.12, 0.23, 0.54) });
  page.drawText(`${courseTitle} - ${lesson.title}`, { x: 40, y: 760, size: 13, font });
  let y = 725;
  for (const kp of lesson.keyPoints) {
    if (y < 60) break;
    page.drawText(`• ${kp.replace(/[^\x20-\x7E]/g, ' ').slice(0, 85)}`, { x: 40, y, size: 10, font });
    y -= 20;
  }
  return Buffer.from(await pdfDoc.save());
}

export async function generateCertificatePdf(params: {
  cert: CertificateRecord;
  verifyUrl: string;
}): Promise<Buffer> {
  const { cert, verifyUrl } = params;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 180,
    margin: 1,
    color: { dark: '#1E3A8A', light: '#FFFFFF' },
  });

  // Read server-only logo & signature files from disk (never publicly exposed)
  const iconSvgPath = path.resolve(process.cwd(), 'public', 'icon.svg');
  const iconSvg = fs.existsSync(iconSvgPath) ? fs.readFileSync(iconSvgPath, 'utf8') : '';

  const sigPngPath = path.resolve(process.cwd(), 'server', 'assets', 'signature.png');
  const sigBase64 = fs.existsSync(sigPngPath)
    ? `data:image/png;base64,${fs.readFileSync(sigPngPath).toString('base64')}`
    : '';

  const levelDisplay = cert.level.charAt(0).toUpperCase() + cert.level.slice(1);
  const formattedDate = new Date(cert.issueDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Auto-scale long student or course names cleanly
  const nameFontSize = cert.fullName.length > 28 ? '28px' : cert.fullName.length > 20 ? '33px' : '38px';
  const courseFontSize = cert.courseTitle.length > 36 ? '18px' : '22px';

  const execPath = findChromiumPath();
  if (execPath) {
    const browser = await chromium.launch({
      executablePath: execPath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    try {
      const page = await browser.newPage();
      const html = `<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 landscape; margin: 0; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              width: 297mm;
              height: 210mm;
              font-family: 'Noto Sans', 'Liberation Sans', sans-serif;
              background: #F8FAFC;
              color: #0F172A;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 10mm;
            }
            .outer-frame {
              width: 100%;
              height: 100%;
              background: #FFFFFF;
              border: 4px solid #1E3A8A;
              padding: 4mm;
              position: relative;
            }
            .inner-frame {
              width: 100%;
              height: 100%;
              border: 2px solid #C59B27;
              padding: 11mm 16mm;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              position: relative;
              background: radial-gradient(circle at top right, rgba(13, 148, 136, 0.06), transparent 45%),
                          radial-gradient(circle at bottom left, rgba(30, 58, 138, 0.05), transparent 45%);
            }
            .corner {
              position: absolute;
              width: 22px;
              height: 22px;
              border-color: #0D9488;
              border-style: solid;
            }
            .tl { top: 8px; left: 8px; border-width: 3px 0 0 3px; }
            .tr { top: 8px; right: 8px; border-width: 3px 3px 0 0; }
            .bl { bottom: 8px; left: 8px; border-width: 0 0 3px 3px; }
            .br { bottom: 8px; right: 8px; border-width: 0 3px 3px 0; }
          </style>
        </head>
        <body>
          <div class="outer-frame">
            <div class="inner-frame">
              <div class="corner tl"></div>
              <div class="corner tr"></div>
              <div class="corner bl"></div>
              <div class="corner br"></div>

              <!-- Top Brand Header -->
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div style="width:44px; height:44px;">${iconSvg.replace('<svg ', '<svg style="width:100%;height:100%;display:block;" ')}</div>
                  <div>
                    <div style="font-size:20px; font-weight:800; color:#1E3A8A; letter-spacing:-0.01em;">Digital Learning Hub</div>
                    <div style="font-size:11px; font-weight:600; color:#0D9488; letter-spacing:0.06em; text-transform:uppercase;">Free Digital Skills &amp; Languages Platform</div>
                  </div>
                </div>
                <div style="text-align:right; font-size:11px; color:#475569;">
                  <div>Certificate ID: <strong style="color:#1E3A8A;">${escapeHtml(cert.certId)}</strong></div>
                  <div>Issued: ${escapeHtml(formattedDate)}</div>
                </div>
              </div>

              <!-- Center Certificate Body -->
              <div style="text-align:center; padding: 0 24px;">
                <div style="font-size:13px; font-weight:700; color:#C59B27; letter-spacing:0.22em; text-transform:uppercase; margin-bottom:6px;">
                  Certificate of Course Completion
                </div>
                <div style="width:120px; height:2px; background:linear-gradient(90deg, transparent, #C59B27, transparent); margin:0 auto 14px auto;"></div>
                <div style="font-size:15px; color:#475569; margin-bottom:10px;">
                  This certifies that
                </div>
                <div style="font-size:${nameFontSize}; font-weight:800; color:#1E3A8A; margin:0 auto 10px auto; max-width:92%; word-wrap:break-word; line-height:1.2; border-bottom:1.5px solid #CBD5E1; display:inline-block; padding:0 24px 6px 24px;">
                  ${escapeHtml(cert.fullName)}
                </div>
                <div style="font-size:15px; color:#334155; margin-top:8px; line-height:1.5;">
                  has successfully completed the
                </div>
                <div style="font-size:${courseFontSize}; font-weight:700; color:#0D9488; margin:6px auto 4px auto; max-width:88%; word-wrap:break-word;">
                  ${escapeHtml(cert.courseTitle)} course (${escapeHtml(levelDisplay)})
                </div>
                <div style="font-size:14px; color:#475569; margin-top:6px;">
                  with a verified Final Exam score of <strong style="color:#1E3A8A;">${cert.score}%</strong>
                </div>
              </div>

              <!-- Bottom Signature, Disclaimer, and QR Code -->
              <div style="display:flex; align-items:flex-end; justify-content:space-between; gap:20px;">
                <div style="text-align:center; min-width:210px;">
                  ${
                    sigBase64
                      ? `<img src="${sigBase64}" alt="Founder Signature" style="height:54px; width:auto; display:block; margin:0 auto -4px auto;" />`
                      : ''
                  }
                  <div style="width:190px; border-top:1.5px solid #0F172A; margin:4px auto 4px auto;"></div>
                  <div style="font-size:14px; font-weight:700; color:#0F172A;">Muhammad Zakariya</div>
                  <div style="font-size:11.5px; font-weight:600; color:#0D9488;">Founder</div>
                </div>

                <div style="text-align:center; flex:1; padding:0 12px;">
                  <div style="font-size:10px; color:#64748B; line-height:1.45;">
                    Issued by Digital Learning Hub for independent self-paced digital skill completion.<br/>
                    This certificate is not a government, university, or official academic accreditation.
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:10px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px; padding:8px 10px;">
                  <img src="${qrDataUrl}" alt="Verification QR" style="width:74px; height:74px; display:block;" />
                  <div style="font-size:10px; color:#475569; line-height:1.35;">
                    <div style="font-weight:700; color:#1E3A8A;">Scan to Verify</div>
                    <div>ID: ${escapeHtml(cert.certId)}</div>
                    <div>Score: ${cert.score}%</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </body>
      </html>`;

      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: true,
        printBackground: true,
        margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  // Fallback pure-JS A4 landscape certificate
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const page = pdfDoc.addPage([842, 595]);
  page.drawText('Digital Learning Hub', { x: 60, y: 510, size: 22, font, color: rgb(0.12, 0.23, 0.54) });
  page.drawText('Certificate of Course Completion', { x: 240, y: 430, size: 24, font });
  page.drawText(cert.fullName, { x: 280, y: 360, size: 28, font, color: rgb(0.12, 0.23, 0.54) });
  page.drawText(`${cert.courseTitle} (${levelDisplay}) - ${cert.score}%`, { x: 220, y: 310, size: 16, font });
  page.drawText(`Certificate ID: ${cert.certId} | Founder: Muhammad Zakariya`, { x: 60, y: 80, size: 12, font });
  return Buffer.from(await pdfDoc.save());
}

export async function generateResumePdf(resume: {
  template: 'classic' | 'modern';
  fullName: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string;
  languages: string;
  education: { school: string; degree: string; year: string }[];
  experience: { role: string; company: string; duration: string; details: string }[];
}): Promise<Buffer> {
  const skillsList = (resume.skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const langsList = (resume.languages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const eduList = (resume.education || []).filter((e) => e.school.trim() || e.degree.trim());
  const expList = (resume.experience || []).filter((e) => e.role.trim() || e.company.trim());

  const execPath = findChromiumPath();
  if (execPath) {
    const browser = await chromium.launch({
      executablePath: execPath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    try {
      const page = await browser.newPage();
      const isModern = resume.template === 'modern';
      const contactLine = [resume.email, resume.phone, resume.location]
        .map((v) => v.trim())
        .filter(Boolean)
        .map(escapeHtml)
        .join('  ·  ');

      const html = `<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>${MULTILINGUAL_FONT_CSS}</style>
        </head>
        <body style="padding: ${isModern ? '0' : '26px 34px'}; color:#0F172A; font-size:13px;">
          ${
            isModern
              ? `<div style="background:#1E3A8A; color:#FFFFFF; padding:26px 34px;">
                   <h1 style="margin:0; font-size:26px; font-weight:800;">${escapeHtml(resume.fullName || 'Your Name')}</h1>
                   ${contactLine ? `<div style="margin-top:6px; font-size:12px; color:#CBD5E1;">${contactLine}</div>` : ''}
                 </div>
                 <div style="padding:24px 34px;">`
              : `<header style="border-bottom:2px solid #0F172A; padding-bottom:10px; margin-bottom:18px;">
                   <h1 style="margin:0; font-size:26px; font-weight:800; color:#1E3A8A;">${escapeHtml(resume.fullName || 'Your Name')}</h1>
                   ${contactLine ? `<div style="margin-top:4px; font-size:12px; color:#475569;">${contactLine}</div>` : ''}
                 </header><div>`
          }

          ${
            resume.summary.trim()
              ? `<section style="margin-bottom:16px;">
                   <h2 style="font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:${isModern ? '#0D9488' : '#1E3A8A'}; border-bottom:1px solid #E2E8F0; padding-bottom:4px; margin:0 0 8px 0;">Summary</h2>
                   <p style="margin:0; line-height:1.6;">${wrapBidiText(resume.summary)}</p>
                 </section>`
              : ''
          }

          ${
            expList.length > 0
              ? `<section style="margin-bottom:16px;">
                   <h2 style="font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:${isModern ? '#0D9488' : '#1E3A8A'}; border-bottom:1px solid #E2E8F0; padding-bottom:4px; margin:0 0 8px 0;">Experience</h2>
                   ${expList
                     .map(
                       (exp) => `
                     <div style="margin-bottom:10px;">
                       <div style="display:flex; justify-content:space-between; font-weight:700;">
                         <span>${wrapBidiText(exp.role)}${exp.company ? ` — ${wrapBidiText(exp.company)}` : ''}</span>
                         <span style="color:#64748B; font-weight:500;">${escapeHtml(exp.duration)}</span>
                       </div>
                       ${exp.details.trim() ? `<p style="margin:4px 0 0 0; color:#334155;">${wrapBidiText(exp.details)}</p>` : ''}
                     </div>`
                     )
                     .join('')}
                 </section>`
              : ''
          }

          ${
            eduList.length > 0
              ? `<section style="margin-bottom:16px;">
                   <h2 style="font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:${isModern ? '#0D9488' : '#1E3A8A'}; border-bottom:1px solid #E2E8F0; padding-bottom:4px; margin:0 0 8px 0;">Education</h2>
                   ${eduList
                     .map(
                       (ed) => `
                     <div style="margin-bottom:8px; display:flex; justify-content:space-between;">
                       <div><strong>${wrapBidiText(ed.degree)}</strong>${ed.school ? ` · ${wrapBidiText(ed.school)}` : ''}</div>
                       <div style="color:#64748B;">${escapeHtml(ed.year)}</div>
                     </div>`
                     )
                     .join('')}
                 </section>`
              : ''
          }

          ${
            skillsList.length > 0
              ? `<section style="margin-bottom:16px;">
                   <h2 style="font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:${isModern ? '#0D9488' : '#1E3A8A'}; border-bottom:1px solid #E2E8F0; padding-bottom:4px; margin:0 0 8px 0;">Skills</h2>
                   <p style="margin:0;">${skillsList.map(escapeHtml).join('  ·  ')}</p>
                 </section>`
              : ''
          }

          ${
            langsList.length > 0
              ? `<section>
                   <h2 style="font-size:13px; text-transform:uppercase; letter-spacing:0.06em; color:${isModern ? '#0D9488' : '#1E3A8A'}; border-bottom:1px solid #E2E8F0; padding-bottom:4px; margin:0 0 8px 0;">Languages</h2>
                   <p style="margin:0;">${langsList.map(escapeHtml).join('  ·  ')}</p>
                 </section>`
              : ''
          }
          </div>
        </body>
      </html>`;

      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: isModern ? { top: '0mm', right: '0mm', bottom: '10mm', left: '0mm' } : { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const page = pdfDoc.addPage([595, 842]);
  page.drawText(resume.fullName || 'Resume', { x: 45, y: 785, size: 22, font, color: rgb(0.12, 0.23, 0.54) });
  return Buffer.from(await pdfDoc.save());
}

export async function generateExamLessonPdf(params: {
  lesson: ExamLessonContent;
  examTitle: string;
}): Promise<Buffer> {
  const { lesson, examTitle } = params;
  return generateLessonPdf({
    lesson: {
      courseId: lesson.examId,
      level: 'intermediate',
      moduleIndex: 1,
      lessonIndex: 1,
      uiLang: lesson.uiLang,
      title: `${examTitle}: ${lesson.title}`,
      learningGoals: lesson.learningGoals,
      sections: lesson.sections,
      diagramOrTable: lesson.diagramOrTable || null,
      difficultWords: (lesson.formulaSheet || []).map((f) => ({
        word: `${f.name}: ${f.formula}`,
        meaning: f.meaning,
      })),
      keyPoints: lesson.keyPoints,
      practiceActivity: lesson.practiceTips || '',
      generatedAt: lesson.generatedAt,
      verified: lesson.verified,
    },
    courseTitle: examTitle,
    mode: 'notes',
    uiLang: lesson.uiLang,
  });
}


