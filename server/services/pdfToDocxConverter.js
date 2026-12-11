import fsp from 'fs/promises';
import sharp from 'sharp';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const { OPS } = pdfjsLib;

export async function detectPdfToDocxEngine() {
  if (process.env.PDF_TO_DOCX_CONVERTER_URL) {
    return {
      engine: 'remote-converter',
      ready: true,
      detail: 'Dedicated remote PDF-to-DOCX conversion service configured.',
    };
  }
  return {
    engine: 'pdfjs-docx-ocr',
    ready: true,
    detail: 'Built-in PDF.js layout reconstruction + Sharp image extraction + Tesseract OCR engine ready.',
  };
}

export function validatePdfBuffer(buffer) {
  if (!buffer || buffer.length < 8) {
    throw new Error('The uploaded PDF file is empty or corrupted.');
  }
  if (buffer.subarray(0, 4).toString() !== '%PDF') {
    throw new Error('Invalid PDF file. Please upload a valid .pdf document.');
  }
}

async function convertViaRemoteService(buffer, originalName) {
  const endpoint = process.env.PDF_TO_DOCX_CONVERTER_URL.replace(/\/$/, '');
  const form = new FormData();
  form.append('files', new Blob([buffer], { type: 'application/pdf' }), originalName);

  const headers = {};
  if (process.env.PDF_TO_DOCX_API_KEY) {
    headers['Authorization'] = `Bearer ${process.env.PDF_TO_DOCX_API_KEY}`;
  }

  const res = await fetch(endpoint, { method: 'POST', headers, body: form });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Remote PDF-to-DOCX service failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

function isBoldFont(fontName = '') {
  return /bold|black|heavy|semibold|demi/i.test(fontName);
}

function isItalicFont(fontName = '') {
  return /italic|oblique/i.test(fontName);
}

function groupTextItemsIntoLines(items, styles = {}) {
  const enriched = [];
  for (const item of items) {
    const str = item.str;
    if (!str || !str.trim()) continue;
    const [, , , sy, x, y] = item.transform;
    const fontSize = Math.max(6, Math.round(Math.abs(sy) || item.height || 11));
    const width = Math.max(1, item.width || str.length * fontSize * 0.5);
    const styleMeta = styles[item.fontName] || {};
    const fontFamily = styleMeta.fontFamily || item.fontName || '';
    enriched.push({
      str,
      x,
      y,
      width,
      fontSize,
      bold: isBoldFont(item.fontName) || isBoldFont(fontFamily),
      italic: isItalicFont(item.fontName) || isItalicFont(fontFamily),
    });
  }

  // Sort top-to-bottom (higher y first in PDF coords), then left-to-right
  enriched.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const lines = [];
  for (const item of enriched) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine.y - item.y) <= Math.max(3.5, item.fontSize * 0.42)) {
      lastLine.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.minX = line.items[0].x;
    const last = line.items[line.items.length - 1];
    line.maxX = last.x + last.width;
    line.maxFontSize = Math.max(...line.items.map((i) => i.fontSize));
    line.text = line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  }

  return lines;
}

/**
 * Splits a line into horizontal column cells when there is a large horizontal gap (> 22pt).
 */
function splitLineIntoCells(line) {
  const cells = [];
  let current = [line.items[0]];
  for (let i = 1; i < line.items.length; i++) {
    const prev = line.items[i - 1];
    const curr = line.items[i];
    const gap = curr.x - (prev.x + prev.width);
    if (gap > 22) {
      cells.push({
        x: current[0].x,
        items: current,
        text: current.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim(),
      });
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  if (current.length) {
    cells.push({
      x: current[0].x,
      items: current,
      text: current.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim(),
    });
  }
  return cells;
}

function buildTextRuns(items, fontSizePt) {
  return items.map((it, idx) => {
    const needsSpace = idx > 0 && !it.str.startsWith(' ') && !items[idx - 1].str.endsWith(' ');
    return new TextRun({
      text: `${needsSpace ? ' ' : ''}${it.str}`,
      bold: it.bold,
      italics: it.italic,
      size: Math.round((fontSizePt || it.fontSize || 11) * 2), // half-points
    });
  });
}

function makeTableFromRows(rowCellsList) {
  const colCount = Math.max(...rowCellsList.map((r) => r.length));
  const tableBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rowCellsList.map((cells, rowIdx) => {
      const padded = [...cells];
      while (padded.length < colCount) padded.push({ items: [], text: '' });
      return new TableRow({
        children: padded.map((cell) => {
          const runs = cell.items?.length
            ? buildTextRuns(cell.items, cell.items[0].fontSize)
            : [new TextRun({ text: cell.text || '' })];
          return new TableCell({
            shading:
              rowIdx === 0
                ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' }
                : undefined,
            borders: {
              top: tableBorder,
              bottom: tableBorder,
              left: tableBorder,
              right: tableBorder,
            },
            children: [
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: runs,
              }),
            ],
          });
        }),
      });
    }),
  });
}

async function extractPageImages(page) {
  const extracted = [];
  try {
    const opList = await page.getOperatorList();
    const seen = new Set();
    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const objId = opList.argsArray[i]?.[0];
        if (!objId || seen.has(String(objId))) continue;
        seen.add(String(objId));

        let imgObj = null;
        if (fn === OPS.paintInlineImageXObject && typeof objId === 'object') {
          imgObj = objId;
        } else {
          imgObj = await new Promise((resolve) => {
            try {
              page.objs.get(objId, (obj) => resolve(obj || null));
            } catch {
              resolve(null);
            }
          });
        }

        if (!imgObj || !imgObj.data || !imgObj.width || !imgObj.height) continue;

        const channels =
          imgObj.kind === 1
            ? 1
            : imgObj.kind === 2
              ? 3
              : imgObj.kind === 3
                ? 4
                : Math.max(1, Math.round(imgObj.data.length / (imgObj.width * imgObj.height)));

        if (![1, 3, 4].includes(channels)) continue;

        const pngBuf = await sharp(Buffer.from(imgObj.data), {
          raw: { width: imgObj.width, height: imgObj.height, channels },
        })
          .png()
          .toBuffer();

        extracted.push({
          buffer: pngBuf,
          width: imgObj.width,
          height: imgObj.height,
        });
      }
    }
  } catch {
    // Non-fatal if an image XObject cannot be decoded
  }
  return extracted;
}

async function runOcrOnImages(images) {
  if (!images.length) return [];
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  const texts = [];
  try {
    for (const img of images) {
      const { data } = await worker.recognize(img.buffer);
      if (data?.text?.trim()) {
        texts.push(data.text.trim());
      }
    }
  } finally {
    await worker.terminate().catch(() => {});
  }
  return texts;
}

function detectAlignment(line, pageWidth) {
  const lineWidth = line.maxX - line.minX;
  const center = line.minX + lineWidth / 2;
  if (Math.abs(center - pageWidth / 2) < 28 && lineWidth < pageWidth * 0.72) {
    return AlignmentType.CENTER;
  }
  if (line.minX > pageWidth * 0.55 && line.maxX > pageWidth * 0.82) {
    return AlignmentType.RIGHT;
  }
  return AlignmentType.LEFT;
}

async function convertViaPdfJsAndDocx(buffer) {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;

  const children = [];
  let ocrPagesCount = 0;
  let firstPageWidthTwips = 12240;
  let firstPageHeightTwips = 15840;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      if (pageNum === 1) {
        firstPageWidthTwips = Math.round(viewport.width * 20);
        firstPageHeightTwips = Math.round(viewport.height * 20);
      }

      const textContent = await page.getTextContent();
      const lines = groupTextItemsIntoLines(textContent.items, textContent.styles);
      const images = await extractPageImages(page);

      const totalChars = lines.reduce((sum, l) => sum + l.text.length, 0);
      const isScannedPage = totalChars < 15 && images.length > 0;

      if (pageNum > 1) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      }

      if (isScannedPage) {
        ocrPagesCount += 1;
        const ocrTexts = await runOcrOnImages(images);
        if (ocrTexts.length > 0) {
          for (const block of ocrTexts) {
            for (const lineStr of block.split(/\r?\n/)) {
              const trimmed = lineStr.trim();
              if (!trimmed) continue;
              children.push(
                new Paragraph({
                  spacing: { after: 100 },
                  children: [new TextRun({ text: trimmed, size: 22 })],
                })
              );
            }
          }
        }
      } else {
        // Compute median body font size for heading detection
        const fontSizes = lines.map((l) => l.maxFontSize).sort((a, b) => a - b);
        const medianFont = fontSizes.length ? fontSizes[Math.floor(fontSizes.length / 2)] : 11;

        let idx = 0;
        while (idx < lines.length) {
          const line = lines[idx];
          const cells = splitLineIntoCells(line);

          // Detect multi-row table block
          if (cells.length >= 2) {
            const tableRows = [cells];
            let j = idx + 1;
            while (j < lines.length) {
              const nextCells = splitLineIntoCells(lines[j]);
              if (nextCells.length >= 2) {
                tableRows.push(nextCells);
                j++;
              } else {
                break;
              }
            }
            if (tableRows.length >= 2) {
              children.push(makeTableFromRows(tableRows));
              children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
              idx = j;
              continue;
            }
          }

          const isH1 = line.maxFontSize >= medianFont * 1.45;
          const isH2 = !isH1 && line.maxFontSize >= medianFont * 1.22;
          const alignment = detectAlignment(line, viewport.width);

          children.push(
            new Paragraph({
              heading: isH1 ? HeadingLevel.HEADING_1 : isH2 ? HeadingLevel.HEADING_2 : undefined,
              alignment,
              spacing: { before: isH1 || isH2 ? 160 : 40, after: 100 },
              children: buildTextRuns(line.items, line.maxFontSize),
            })
          );
          idx++;
        }
      }

      // Embed extracted images (excluding full-page scanned backgrounds when OCR succeeded)
      for (const img of images) {
        if (isScannedPage && img.width >= viewport.width * 0.8 && ocrPagesCount > 0) {
          continue;
        }
        const maxDisplayW = 480;
        const scale = img.width > maxDisplayW ? maxDisplayW / img.width : 1;
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 100 },
            children: [
              new ImageRun({
                data: img.buffer,
                transformation: {
                  width: Math.max(40, Math.round(img.width * scale)),
                  height: Math.max(40, Math.round(img.height * scale)),
                },
                type: 'png',
              }),
            ],
          })
        );
      }
    }

    if (children.length === 0) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: 'No extractable text or images were found in this PDF.' })],
        })
      );
    }

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              size: {
                width: firstPageWidthTwips,
                height: firstPageHeightTwips,
              },
              margin: {
                top: 1080,
                right: 1080,
                bottom: 1080,
                left: 1080,
              },
            },
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: 'Page ', size: 18, color: '64748B' }),
                    new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '64748B' }),
                    new TextRun({ text: ' of ', size: 18, color: '64748B' }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: '64748B' }),
                  ],
                }),
              ],
            }),
          },
          children,
        },
      ],
    });

    const docxBuffer = await Packer.toBuffer(doc);
    return {
      docxBuffer,
      pageCount: pdf.numPages,
      ocrPagesCount,
      engineUsed: 'pdfjs-docx-ocr',
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export async function convertPdfToDocx(pdfFilePath, originalName = 'document.pdf') {
  const buffer = await fsp.readFile(pdfFilePath);
  validatePdfBuffer(buffer);

  if (process.env.PDF_TO_DOCX_CONVERTER_URL) {
    const docxBuffer = await convertViaRemoteService(buffer, originalName);
    if (!docxBuffer || docxBuffer.length < 100 || docxBuffer[0] !== 0x50 || docxBuffer[1] !== 0x4b) {
      throw new Error('Remote PDF-to-DOCX service returned an invalid DOCX file.');
    }
    return {
      docxBuffer,
      pageCount: null,
      ocrPagesCount: 0,
      engineUsed: 'remote-converter',
    };
  }

  return convertViaPdfJsAndDocx(buffer);
}
