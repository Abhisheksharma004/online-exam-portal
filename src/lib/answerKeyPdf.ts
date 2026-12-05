export interface AnswerKeyPdfQuestion {
  id: number;
  sectionName: string;
  questionText: string;
  options: string[];
  correctOption: number;
  selectedOption: number | null;
  marks: number;
  negativeMarks: number;
  explanation?: string;
}

export interface AnswerKeyPdfMeta {
  testTitle: string;
  category?: string;
  date?: string;
  score?: number;
  totalMarks?: number;
  accuracy?: number;
  airRank?: number;
  correctCount?: number;
  incorrectCount?: number;
  unattemptedCount?: number;
  studentName: string;
  studentEmail: string;
}

interface PdfPageImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Builds a valid multi-page PDF 1.4 binary wrapping JPEG page images (DCTDecode).
 * Supports arbitrary Unicode scripts (English, Hindi/Devanagari, math symbols)
 * because glyphs are pre-rasterized via the browser canvas engine.
 */
export function buildPdfFromJpegPages(pages: PdfPageImage[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (text: string) => pushBytes(encoder.encode(text));

  pushStr("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const objOffsets: number[] = [];
  const totalPages = pages.length;
  // Object IDs: 1 = Catalog, 2 = Pages, then per page (3 objects: Page, Contents, Image)
  const pageObjIds: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjIds.push(3 + i * 3);
  }

  // 1 0 obj: Catalog
  objOffsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2 0 obj: Pages
  objOffsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`
  );

  // A4 portrait size in PDF points (72 DPI)
  const ptW = 595.28;
  const ptH = 841.89;

  for (let i = 0; i < totalPages; i++) {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;
    const pg = pages[i];

    // Page object
    objOffsets[pageId] = offset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(
        2
      )}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    // Content stream drawing the full-page JPEG
    const streamCmd = `q\n${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm\n/Im${i} Do\nQ\n`;
    objOffsets[contentId] = offset;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
    );

    // JPEG Image XObject
    objOffsets[imgId] = offset;
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`
    );
    pushBytes(pg.bytes);
    pushStr("\nendstream\nendobj\n");
  }

  const maxObjId = 2 + totalPages * 3;
  const xrefOffset = offset;
  pushStr(`xref\n0 ${maxObjId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= maxObjId; id++) {
    const offStr = String(objOffsets[id] || 0).padStart(10, "0");
    pushStr(`${offStr} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const blobParts: BlobPart[] = chunks.map((chunk) => {
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: "application/pdf" });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || "").split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = "";
        }
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          // Break unusually long tokens cleanly character-by-character
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [""];
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Canvas export failed"));
      },
      "image/jpeg",
      0.92
    );
  });
  const ab = await blob.arrayBuffer();
  return new Uint8Array(ab);
}

async function loadBrandLogo(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return null;
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates and directly triggers a browser `.pdf` download for a submitted test Answer Key.
 */
export async function downloadAnswerKeyPdf(
  questions: AnswerKeyPdfQuestion[],
  meta: AnswerKeyPdfMeta
): Promise<void> {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN = 60;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const MAX_Y = PAGE_H - 76;
  const FONT_FAMILY =
    '"Inter", "Noto Sans Devanagari", "Kohinoor Devanagari", "Segoe UI", Arial, sans-serif';

  const logoImg = await loadBrandLogo("/logo.png");
  const canvases: HTMLCanvasElement[] = [];

  const drawPageWatermark = (pageCtx: CanvasRenderingContext2D) => {
    pageCtx.save();
    pageCtx.translate(PAGE_W / 2, PAGE_H / 2);
    pageCtx.rotate((-32 * Math.PI) / 180);
    pageCtx.globalAlpha = 0.09;

    if (logoImg) {
      pageCtx.drawImage(logoImg, -110, -210, 220, 220);
    }

    pageCtx.textAlign = "center";
    pageCtx.fillStyle = "#dc2626";
    pageCtx.font = `900 76px ${FONT_FAMILY}`;
    pageCtx.fillText("YOUR EXAMS TEST", 0, logoImg ? 32 : -36);

    pageCtx.fillStyle = "#475569";
    pageCtx.font = `700 26px ${FONT_FAMILY}`;
    pageCtx.fillText("OFFICIAL ANSWER KEY & SOLUTIONS", 0, logoImg ? 122 : 54);
    pageCtx.restore();
  };

  const createNewPage = (
    isFirstPage = false
  ): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    cursorY: number;
  } => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const pageCtx = canvas.getContext("2d");
    if (!pageCtx) throw new Error("2D Canvas context unavailable");
    pageCtx.fillStyle = "#ffffff";
    pageCtx.fillRect(0, 0, PAGE_W, PAGE_H);
    pageCtx.textBaseline = "top";

    // Watermark (Logo + Heading) on every page
    drawPageWatermark(pageCtx);

    let startY = MARGIN;
    if (!isFirstPage) {
      // Compact Running Heading with Logo on Page 2+
      pageCtx.fillStyle = "#dc2626";
      pageCtx.fillRect(MARGIN, startY, CONTENT_W, 3);
      startY += 12;

      let brandTextX = MARGIN;
      if (logoImg) {
        pageCtx.drawImage(logoImg, MARGIN, startY - 2, 24, 24);
        brandTextX = MARGIN + 34;
      }
      pageCtx.fillStyle = "#dc2626";
      pageCtx.font = `800 15px ${FONT_FAMILY}`;
      pageCtx.fillText("YOUR EXAMS TEST  •  ANSWER KEY", brandTextX, startY + 2);

      pageCtx.fillStyle = "#475569";
      pageCtx.font = `700 15px ${FONT_FAMILY}`;
      const rightLabel =
        meta.testTitle.length > 48
          ? `${meta.testTitle.slice(0, 45)}...`
          : meta.testTitle;
      const lblW = pageCtx.measureText(rightLabel).width;
      pageCtx.fillText(rightLabel, MARGIN + CONTENT_W - lblW, startY + 2);

      startY += 32;
      pageCtx.strokeStyle = "#cbd5e1";
      pageCtx.lineWidth = 1;
      pageCtx.beginPath();
      pageCtx.moveTo(MARGIN, startY);
      pageCtx.lineTo(MARGIN + CONTENT_W, startY);
      pageCtx.stroke();
      startY += 18;
    }

    canvases.push(canvas);
    return { canvas, ctx: pageCtx, cursorY: startY };
  };

  let page = createNewPage(true);
  let ctx = page.ctx;
  let y = page.cursorY;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > MAX_Y && y > MARGIN + 72) {
      page = createNewPage(false);
      ctx = page.ctx;
      y = page.cursorY;
    }
  };

  // --- Page 1 Structured Header (Logo + Brand Heading + Test Title + Clean Info Strip) ---
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(MARGIN, y, CONTENT_W, 5);
  y += 18;

  let brandX = MARGIN;
  if (logoImg) {
    ctx.drawImage(logoImg, MARGIN, y, 52, 52);
    brandX = MARGIN + 66;
  }

  ctx.fillStyle = "#dc2626";
  ctx.font = `900 24px ${FONT_FAMILY}`;
  ctx.fillText("YOUR EXAMS TEST", brandX, y + 4);

  ctx.fillStyle = "#64748b";
  ctx.font = `700 14px ${FONT_FAMILY}`;
  ctx.fillText("OFFICIAL ANSWER KEY & SOLUTION SHEET", brandX, y + 34);

  if (meta.category || meta.date) {
    const rightTop = meta.category ? meta.category.toUpperCase() : "";
    const rightSub = meta.date ? meta.date : "";
    if (rightTop) {
      ctx.font = `800 16px ${FONT_FAMILY}`;
      const rw = ctx.measureText(rightTop).width;
      ctx.fillStyle = "#0f172a";
      ctx.fillText(rightTop, MARGIN + CONTENT_W - rw, y + 6);
    }
    if (rightSub) {
      ctx.font = `600 14px ${FONT_FAMILY}`;
      const sw = ctx.measureText(rightSub).width;
      ctx.fillStyle = "#64748b";
      ctx.fillText(rightSub, MARGIN + CONTENT_W - sw, y + 30);
    }
  }
  y += 66;

  // Hairline between brand identity and test heading
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(MARGIN, y);
  ctx.lineTo(MARGIN + CONTENT_W, y);
  ctx.stroke();
  y += 16;

  // Test Title Heading
  ctx.fillStyle = "#0f172a";
  ctx.font = `900 32px ${FONT_FAMILY}`;
  const titleLines = wrapTextLines(ctx, meta.testTitle, CONTENT_W);
  for (const tLine of titleLines.slice(0, 2)) {
    ctx.fillText(tLine, MARGIN, y);
    y += 40;
  }
  y += 6;

  // Clean Light Metadata Strip
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(MARGIN, y, CONTENT_W, 42);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN, y, CONTENT_W, 42);

  ctx.fillStyle = "#334155";
  ctx.font = `600 16px ${FONT_FAMILY}`;
  const infoParts = [
    `Candidate: ${meta.studentName}`,
    meta.score !== undefined && meta.totalMarks !== undefined
      ? `Score: ${meta.score} / ${meta.totalMarks}`
      : "",
    meta.accuracy !== undefined ? `Accuracy: ${meta.accuracy}%` : "",
    meta.airRank !== undefined ? `AIR #${meta.airRank}` : "",
  ].filter(Boolean);
  ctx.fillText(infoParts.join("    •    "), MARGIN + 18, y + 12);
  y += 62;

  // --- Minimal Compact Answer Key Table ---
  const cols = 10;
  const rows = Math.ceil(questions.length / cols);
  const cellH = 34;
  const cellW = CONTENT_W / cols;

  ctx.fillStyle = "#0f172a";
  ctx.font = `800 17px ${FONT_FAMILY}`;
  ctx.fillText(`Answer Key (${questions.length} Questions)`, MARGIN, y);
  y += 28;

  const gridStartY = y;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.strokeRect(MARGIN, gridStartY, CONTENT_W, rows * cellH);

  questions.forEach((q, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const cx = MARGIN + c * cellW;
    const cy = gridStartY + r * cellH;

    ctx.strokeStyle = "#e2e8f0";
    ctx.strokeRect(cx, cy, cellW, cellH);

    ctx.fillStyle = "#64748b";
    ctx.font = `600 15px ${FONT_FAMILY}`;
    ctx.fillText(`${idx + 1}.`, cx + 10, cy + 9);

    const isSkipped = q.selectedOption === null || q.selectedOption === undefined;
    const isCorrect = !isSkipped && q.selectedOption === q.correctOption;
    ctx.fillStyle = isSkipped ? "#0f172a" : isCorrect ? "#047857" : "#dc2626";
    ctx.font = `800 16px ${FONT_FAMILY}`;
    const letter = String.fromCharCode(65 + q.correctOption);
    ctx.fillText(letter, cx + cellW - 26, cy + 9);
  });

  y = gridStartY + rows * cellH + 26;

  // --- Clean Simple Question & Answer List ---
  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    const isSkipped = q.selectedOption === null || q.selectedOption === undefined;
    const isCorrect = !isSkipped && q.selectedOption === q.correctOption;

    const qPrefix = `Q${idx + 1}. `;
    ctx.font = `700 20px ${FONT_FAMILY}`;
    const qLines = wrapTextLines(ctx, `${qPrefix}${q.questionText}`, CONTENT_W);

    const maxOptLen = q.options.reduce((m, o) => Math.max(m, o.length), 0);
    const useTwoCols = q.options.length <= 4 && maxOptLen <= 28;

    ctx.font = `500 18px ${FONT_FAMILY}`;
    const optColW = useTwoCols ? (CONTENT_W - 24) / 2 - 20 : CONTENT_W - 24;
    const optWrapped = q.options.map((opt, optIdx) => {
      const letter = String.fromCharCode(65 + optIdx);
      const isRight = optIdx === q.correctOption;
      const isUser = !isSkipped && optIdx === q.selectedOption;
      const mark = isRight ? " ✓" : isUser && !isRight ? " ✗" : "";
      return {
        isRight,
        isUser,
        lines: wrapTextLines(ctx, `(${letter}) ${opt}${mark}`, optColW),
      };
    });

    const hasExp = Boolean(q.explanation && q.explanation.trim().length > 0);
    ctx.font = `500 16px ${FONT_FAMILY}`;
    const expLines = hasExp
      ? wrapTextLines(ctx, `Explanation: ${q.explanation!.trim()}`, CONTENT_W - 24)
      : [];

    const metaH = 22;
    const qTextH = qLines.length * 27 + 6;
    let optsH = 0;
    if (useTwoCols) {
      for (let i = 0; i < optWrapped.length; i += 2) {
        const leftLines = optWrapped[i]?.lines.length || 1;
        const rightLines = optWrapped[i + 1]?.lines.length || 0;
        optsH += Math.max(leftLines, rightLines) * 24 + 6;
      }
    } else {
      optsH = optWrapped.reduce((s, o) => s + o.lines.length * 24 + 5, 0);
    }
    const ansLineH = 26;
    const expH = hasExp ? expLines.length * 22 + 8 : 0;
    const blockH = metaH + qTextH + optsH + ansLineH + expH + 18;

    ensureSpace(blockH);

    // Subtle hairline separator between questions
    if (idx > 0 && y > MARGIN + 10) {
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y);
      ctx.lineTo(MARGIN + CONTENT_W, y);
      ctx.stroke();
      y += 14;
    }

    // Small muted section + status meta line
    ctx.fillStyle = "#64748b";
    ctx.font = `600 14px ${FONT_FAMILY}`;
    ctx.fillText(q.sectionName, MARGIN, y);

    const statusLabel = isSkipped
      ? "Skipped"
      : isCorrect
        ? `Correct (+${q.marks})`
        : `Incorrect (-${q.negativeMarks})`;
    ctx.fillStyle = isSkipped ? "#64748b" : isCorrect ? "#047857" : "#dc2626";
    ctx.font = `700 14px ${FONT_FAMILY}`;
    const statusW = ctx.measureText(statusLabel).width;
    ctx.fillText(statusLabel, MARGIN + CONTENT_W - statusW, y);
    y += metaH;

    // Question Statement
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 20px ${FONT_FAMILY}`;
    for (const line of qLines) {
      ctx.fillText(line, MARGIN, y);
      y += 27;
    }
    y += 4;

    // Clean Plain Options (no heavy boxes)
    if (useTwoCols) {
      for (let i = 0; i < optWrapped.length; i += 2) {
        const left = optWrapped[i];
        const right = optWrapped[i + 1];
        const rowLines = Math.max(left?.lines.length || 1, right?.lines.length || 0);

        if (left) {
          ctx.fillStyle = left.isRight
            ? "#047857"
            : left.isUser && !left.isRight
              ? "#dc2626"
              : "#334155";
          ctx.font = `${left.isRight ? "700" : "500"} 18px ${FONT_FAMILY}`;
          left.lines.forEach((l, li) => ctx.fillText(l, MARGIN + 20, y + li * 24));
        }
        if (right) {
          ctx.fillStyle = right.isRight
            ? "#047857"
            : right.isUser && !right.isRight
              ? "#dc2626"
              : "#334155";
          ctx.font = `${right.isRight ? "700" : "500"} 18px ${FONT_FAMILY}`;
          right.lines.forEach((l, li) =>
            ctx.fillText(l, MARGIN + 24 + CONTENT_W / 2, y + li * 24)
          );
        }
        y += rowLines * 24 + 6;
      }
    } else {
      for (const opt of optWrapped) {
        ctx.fillStyle = opt.isRight
          ? "#047857"
          : opt.isUser && !opt.isRight
            ? "#dc2626"
            : "#334155";
        ctx.font = `${opt.isRight ? "700" : "500"} 18px ${FONT_FAMILY}`;
        for (const l of opt.lines) {
          ctx.fillText(l, MARGIN + 20, y);
          y += 24;
        }
        y += 4;
      }
    }

    // Concise Answer Line
    const correctChar = String.fromCharCode(65 + q.correctOption);
    const chosenChar = !isSkipped ? String.fromCharCode(65 + (q.selectedOption ?? 0)) : "-";
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 16px ${FONT_FAMILY}`;
    ctx.fillText(
      `Answer: (${correctChar})${!isSkipped ? `   •   Your Choice: (${chosenChar})` : ""}`,
      MARGIN + 20,
      y + 2
    );
    y += ansLineH;

    // Optional Explanation
    if (hasExp) {
      ctx.fillStyle = "#475569";
      ctx.font = `500 16px ${FONT_FAMILY}`;
      for (const l of expLines) {
        ctx.fillText(l, MARGIN + 20, y);
        y += 22;
      }
      y += 4;
    }

    y += 6;
  }

  await stampFootersAndDownloadPdf(
    canvases,
    "Your Exams Test  •  Verified Answer Key",
    meta.testTitle,
    "answer-key"
  );
}

async function stampFootersAndDownloadPdf(
  canvases: HTMLCanvasElement[],
  footerBrandText: string,
  fileNameBase: string,
  suffix: string
): Promise<void> {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN = 60;
  const FOOTER_Y = PAGE_H - 42;
  const FONT_FAMILY =
    '"Inter", "Noto Sans Devanagari", "Kohinoor Devanagari", "Segoe UI", Arial, sans-serif';

  const pdfPages: PdfPageImage[] = [];
  for (let i = 0; i < canvases.length; i++) {
    const c = canvases[i];
    const pCtx = c.getContext("2d");
    if (pCtx) {
      pCtx.fillStyle = "#94a3b8";
      pCtx.font = `600 15px ${FONT_FAMILY}`;
      pCtx.fillText(footerBrandText, MARGIN, FOOTER_Y);
      const pgLabel = `Page ${i + 1} of ${canvases.length}`;
      const lblW = pCtx.measureText(pgLabel).width;
      pCtx.fillText(pgLabel, PAGE_W - MARGIN - lblW, FOOTER_Y);
    }
    const bytes = await canvasToJpegBytes(c);
    pdfPages.push({ bytes, width: PAGE_W, height: PAGE_H });
  }

  const pdfBlob = buildPdfFromJpegPages(pdfPages);
  const slug =
    fileNameBase
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "mock-test";

  const blobUrl = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = `${slug}-${suffix}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

export interface ScorecardPdfData {
  id: string;
  testTitle: string;
  category: string;
  date: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  percentile: number;
  airRank: number;
  totalCandidates: number;
  timeSpentMinutes: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  subjectBreakdown: {
    subject: string;
    score: string;
    accuracy: string;
    topperScore: string;
  }[];
  studentName: string;
  studentEmail: string;
}

/**
 * Generates and directly triggers a browser `.pdf` download for a Student Scorecard.
 */
export async function downloadScorecardPdf(card: ScorecardPdfData): Promise<void> {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN = 60;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const FONT_FAMILY =
    '"Inter", "Noto Sans Devanagari", "Kohinoor Devanagari", "Segoe UI", Arial, sans-serif';

  const logoImg = await loadBrandLogo("/logo.png");
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D Canvas context unavailable");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.textBaseline = "top";

  // Diagonal center watermark with logo & brand heading
  ctx.save();
  ctx.translate(PAGE_W / 2, PAGE_H / 2);
  ctx.rotate((-32 * Math.PI) / 180);
  ctx.globalAlpha = 0.09;
  if (logoImg) {
    ctx.drawImage(logoImg, -110, -210, 220, 220);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#dc2626";
  ctx.font = `900 76px ${FONT_FAMILY}`;
  ctx.fillText("YOUR EXAMS TEST", 0, logoImg ? 32 : -36);
  ctx.fillStyle = "#475569";
  ctx.font = `700 26px ${FONT_FAMILY}`;
  ctx.fillText("OFFICIAL STUDENT SCORECARD", 0, logoImg ? 122 : 54);
  ctx.restore();

  let y = MARGIN;
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(MARGIN, y, CONTENT_W, 5);
  y += 20;

  let brandX = MARGIN;
  if (logoImg) {
    ctx.drawImage(logoImg, MARGIN, y, 52, 52);
    brandX = MARGIN + 66;
  }
  ctx.fillStyle = "#dc2626";
  ctx.font = `900 24px ${FONT_FAMILY}`;
  ctx.fillText("YOUR EXAMS TEST", brandX, y + 4);
  ctx.fillStyle = "#64748b";
  ctx.font = `700 14px ${FONT_FAMILY}`;
  ctx.fillText("OFFICIAL EXAMINATION SCORECARD", brandX, y + 34);

  if (card.category) {
    ctx.font = `800 16px ${FONT_FAMILY}`;
    const catW = ctx.measureText(card.category.toUpperCase()).width;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(card.category.toUpperCase(), MARGIN + CONTENT_W - catW, y + 6);
  }
  ctx.font = `600 14px ${FONT_FAMILY}`;
  const dtW = ctx.measureText(card.date).width;
  ctx.fillStyle = "#64748b";
  ctx.fillText(card.date, MARGIN + CONTENT_W - dtW, y + 30);

  y += 68;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(MARGIN, y);
  ctx.lineTo(MARGIN + CONTENT_W, y);
  ctx.stroke();
  y += 18;

  ctx.fillStyle = "#0f172a";
  ctx.font = `900 32px ${FONT_FAMILY}`;
  const tLines = wrapTextLines(ctx, card.testTitle, CONTENT_W);
  for (const tl of tLines.slice(0, 2)) {
    ctx.fillText(tl, MARGIN, y);
    y += 40;
  }
  y += 6;

  ctx.fillStyle = "#475569";
  ctx.font = `600 17px ${FONT_FAMILY}`;
  ctx.fillText(
    `Candidate: ${card.studentName} (${card.studentEmail})   •   Attempt ID: ${card.id}`,
    MARGIN,
    y
  );
  y += 42;

  // Clean 4-column summary metrics grid
  const statCols = [
    { lbl: "TOTAL MARKS", val: `${card.score} / ${card.totalMarks}`, col: "#dc2626" },
    { lbl: "ACCURACY", val: `${card.accuracy}%`, col: "#047857" },
    { lbl: "ALL INDIA RANK", val: `#${card.airRank} / ${card.totalCandidates}`, col: "#0f172a" },
    { lbl: "PERCENTILE", val: `${card.percentile}%`, col: "#2563eb" },
  ];
  const colW = CONTENT_W / 4;
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(MARGIN, y, CONTENT_W, 86);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(MARGIN, y, CONTENT_W, 86);
  statCols.forEach((sc, idx) => {
    const cx = MARGIN + idx * colW;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + 86);
      ctx.stroke();
    }
    ctx.fillStyle = "#64748b";
    ctx.font = `700 14px ${FONT_FAMILY}`;
    ctx.fillText(sc.lbl, cx + 20, y + 16);
    ctx.fillStyle = sc.col;
    ctx.font = `900 26px ${FONT_FAMILY}`;
    ctx.fillText(sc.val, cx + 20, y + 42);
  });
  y += 108;

  // Question Attempt Summary Strip
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.fillText(
    `Correct: ${card.correctCount}    •    Incorrect: ${card.incorrectCount}    •    Unattempted: ${card.unattemptedCount}    •    Time Spent: ${card.timeSpentMinutes} mins`,
    MARGIN,
    y
  );
  y += 44;

  // Section-Wise Table
  if (card.subjectBreakdown.length > 0) {
    ctx.fillStyle = "#0f172a";
    ctx.font = `800 20px ${FONT_FAMILY}`;
    ctx.fillText("Section-Wise Performance Breakdown", MARGIN, y);
    y += 32;

    const rowH = 44;
    const widths = [CONTENT_W * 0.44, CONTENT_W * 0.2, CONTENT_W * 0.18, CONTENT_W * 0.18];
    const drawTableRow = (vals: string[], isHeader: boolean, rowY: number) => {
      ctx.fillStyle = isHeader ? "#f1f5f9" : "#ffffff";
      ctx.fillRect(MARGIN, rowY, CONTENT_W, rowH);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN, rowY, CONTENT_W, rowH);
      let rx = MARGIN;
      vals.forEach((v, vi) => {
        ctx.fillStyle = isHeader
          ? "#475569"
          : vi === 1
            ? "#dc2626"
            : vi === 2
              ? "#047857"
              : "#0f172a";
        ctx.font = `${isHeader ? "800 14px" : vi === 0 ? "700 16px" : "800 16px"} ${FONT_FAMILY}`;
        ctx.fillText(v, rx + 14, rowY + 13);
        rx += widths[vi];
      });
    };

    drawTableRow(["Section", "Your Score", "Accuracy", "Max Score"], true, y);
    y += rowH;
    for (const sub of card.subjectBreakdown) {
      drawTableRow([sub.subject, sub.score, sub.accuracy, sub.topperScore], false, y);
      y += rowH;
    }
  }

  await stampFootersAndDownloadPdf(
    [canvas],
    "Your Exams Test  •  Verified Scorecard",
    card.testTitle,
    "scorecard"
  );
}
