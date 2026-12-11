import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import JSZip from 'jszip';
import mammoth from 'mammoth';

const execFileAsync = promisify(execFile);

const LIBREOFFICE_CANDIDATES = [
  process.env.LIBREOFFICE_PATH,
  'soffice',
  'libreoffice',
  'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
  'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
  '/usr/bin/soffice',
  '/usr/local/bin/soffice',
].filter(Boolean);

const BROWSER_CANDIDATES = [
  process.env.CHROMIUM_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findExistingExecutable(candidates) {
  for (const candidate of candidates) {
    if (candidate.includes(path.sep) || candidate.includes('/')) {
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export async function detectDocxEngine() {
  if (process.env.DOCX_CONVERTER_URL) {
    return { engine: 'remote-libreoffice', ready: true, detail: 'Dedicated remote LibreOffice/Gotenberg service configured.' };
  }
  const sofficePath = findExistingExecutable(LIBREOFFICE_CANDIDATES);
  if (sofficePath) {
    return { engine: 'libreoffice-headless', path: sofficePath, ready: true, detail: 'Local LibreOffice headless engine available.' };
  }
  const browserPath = findExistingExecutable(BROWSER_CANDIDATES);
  if (browserPath) {
    return { engine: 'ooxml-chromium', path: browserPath, ready: true, detail: 'OOXML + Headless Chromium PDF engine available.' };
  }
  return {
    engine: 'unavailable',
    ready: false,
    detail: 'Set DOCX_CONVERTER_URL (Gotenberg/LibreOffice container) or install LibreOffice/Chromium.',
  };
}

export async function validateDocxBuffer(buffer) {
  if (!buffer || buffer.length < 4) {
    throw new Error('The uploaded file is empty or corrupted.');
  }
  // DOCX is a ZIP archive starting with PK\x03\x04
  if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error('Invalid DOCX file. Please upload a valid .docx Word document.');
  }
  const zip = await JSZip.loadAsync(buffer);
  if (!zip.file('word/document.xml')) {
    throw new Error('Invalid DOCX structure: missing word/document.xml.');
  }
  return zip;
}

function twipsToIn(twips, fallbackIn) {
  const num = Number(twips);
  return Number.isFinite(num) && num > 0 ? `${(num / 1440).toFixed(2)}in` : `${fallbackIn}in`;
}

function stripXmlText(xml) {
  return xml
    .replace(/<w:br[^>]*\/>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function extractOoxmlLayout(zip) {
  let pageWidth = '8.50in';
  let pageHeight = '11.00in';
  let marginTop = '0.85in';
  let marginRight = '0.85in';
  let marginBottom = '0.85in';
  let marginLeft = '0.85in';
  let headerText = '';
  let footerText = '';

  try {
    const docXml = await zip.file('word/document.xml')?.async('string');
    if (docXml) {
      const szMatch = docXml.match(/<w:pgSz\b([^>]*)\/?>/i);
      if (szMatch) {
        const wMatch = szMatch[1].match(/w:w="(\d+)"/i);
        const hMatch = szMatch[1].match(/w:h="(\d+)"/i);
        if (wMatch) pageWidth = twipsToIn(wMatch[1], 8.5);
        if (hMatch) pageHeight = twipsToIn(hMatch[1], 11);
      }
      const marMatch = docXml.match(/<w:pgMar\b([^>]*)\/?>/i);
      if (marMatch) {
        const top = marMatch[1].match(/w:top="(\d+)"/i);
        const right = marMatch[1].match(/w:right="(\d+)"/i);
        const bottom = marMatch[1].match(/w:bottom="(\d+)"/i);
        const left = marMatch[1].match(/w:left="(\d+)"/i);
        if (top) marginTop = twipsToIn(top[1], 0.85);
        if (right) marginRight = twipsToIn(right[1], 0.85);
        if (bottom) marginBottom = twipsToIn(bottom[1], 0.85);
        if (left) marginLeft = twipsToIn(left[1], 0.85);
      }
    }

    const headerFile = Object.keys(zip.files).find((k) => /^word\/header\d+\.xml$/i.test(k));
    if (headerFile) {
      const xml = await zip.file(headerFile).async('string');
      headerText = stripXmlText(xml);
    }
    const footerFile = Object.keys(zip.files).find((k) => /^word\/footer\d+\.xml$/i.test(k));
    if (footerFile) {
      const xml = await zip.file(footerFile).async('string');
      footerText = stripXmlText(xml);
    }
  } catch {
    // Use sensible defaults
  }

  return { pageWidth, pageHeight, marginTop, marginRight, marginBottom, marginLeft, headerText, footerText };
}

async function convertViaRemoteService(buffer, originalName) {
  const endpoint = process.env.DOCX_CONVERTER_URL.replace(/\/$/, '');
  const form = new FormData();
  form.append('files', new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), originalName);

  const headers = {};
  if (process.env.DOCX_CONVERTER_API_KEY) {
    headers['Authorization'] = `Bearer ${process.env.DOCX_CONVERTER_API_KEY}`;
  }

  const res = await fetch(endpoint, { method: 'POST', headers, body: form });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Remote document conversion service failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

async function convertViaLibreOffice(sofficePath, docxPath, tempDir) {
  await execFileAsync(
    sofficePath,
    ['--headless', '--norestore', '--nolockcheck', '--convert-to', 'pdf', '--outdir', tempDir, docxPath],
    { timeout: 60_000 }
  );
  const base = path.basename(docxPath, path.extname(docxPath));
  const outPdf = path.join(tempDir, `${base}.pdf`);
  if (!fs.existsSync(outPdf)) {
    throw new Error('LibreOffice did not produce a PDF output file.');
  }
  return fsp.readFile(outPdf);
}

async function convertViaOoxmlChromium(browserPath, buffer, zip, tempDir) {
  const layout = await extractOoxmlLayout(zip);

  // Inject explicit page break markers in a modified copy so mammoth preserves <w:br w:type="page"/>
  let docxBufferForMammoth = buffer;
  try {
    const docFile = zip.file('word/document.xml');
    if (docFile) {
      const xml = await docFile.async('string');
      if (xml.includes('w:type="page"') || xml.includes('pageBreakBefore')) {
        const patched = xml.replace(
          /<w:p\b[^>]*>(?:\s*<w:pPr>[\s\S]*?<\/w:pPr>)?\s*<w:r>\s*<w:br\s+w:type="page"\s*\/>\s*<\/w:r>\s*<\/w:p>/gi,
          '<w:p><w:pPr><w:pStyle w:val="PageBreakMarker"/></w:pPr><w:r><w:t>__COMPRESSOR_PAGE_BREAK__</w:t></w:r></w:p>'
        ).replace(
          /<w:br\s+w:type="page"\s*\/>/gi,
          '<w:t>__COMPRESSOR_PAGE_BREAK__</w:t>'
        );
        zip.file('word/document.xml', patched);
        docxBufferForMammoth = await zip.generateAsync({ type: 'nodebuffer' });
      }
    }
  } catch {
    docxBufferForMammoth = buffer;
  }

  const { value: bodyHtml } = await mammoth.convertToHtml(
    { buffer: docxBufferForMammoth },
    {
      styleMap: [
        "p[style-name='Title'] => h1.doc-title:fresh",
        "p[style-name='Subtitle'] => p.doc-subtitle:fresh",
        "u => u",
      ],
    }
  );

  const htmlWithBreaks = bodyHtml.replace(
    /(?:<p[^>]*>\s*)?__COMPRESSOR_PAGE_BREAK__(?:\s*<\/p>)?/g,
    '<div class="page-break"></div>'
  );

  const escapeHtml = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const fullHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page {
      size: ${layout.pageWidth} ${layout.pageHeight};
      margin: ${layout.marginTop} ${layout.marginRight} ${layout.marginBottom} ${layout.marginLeft};
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Calibri", "Segoe UI", Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.45;
      color: #1e293b;
      margin: 0;
      padding: 0;
    }
    .doc-header {
      font-size: 9pt;
      color: #64748b;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 6px;
      margin-bottom: 14px;
    }
    .doc-footer {
      font-size: 9pt;
      color: #64748b;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      margin-top: 18px;
    }
    h1, h2, h3, h4 { color: #0f172a; margin: 12pt 0 6pt; page-break-after: avoid; }
    h1.doc-title { font-size: 22pt; margin-top: 0; }
    p { margin: 0 0 8pt; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10pt 0;
      page-break-inside: auto;
    }
    tr { page-break-inside: avoid; }
    th, td {
      border: 1px solid #94a3b8;
      padding: 6pt 8pt;
      text-align: left;
      vertical-align: top;
    }
    th { background: #f1f5f9; font-weight: 700; }
    img {
      max-width: 100%;
      height: auto;
      display: block;
      margin: 8pt 0;
      page-break-inside: avoid;
    }
    ul, ol { margin: 6pt 0 8pt 18pt; padding: 0; }
    li { margin-bottom: 3pt; }
    .page-break {
      page-break-before: always;
      break-before: page;
      height: 0;
      margin: 0;
      padding: 0;
    }
  </style>
</head>
<body>
  ${layout.headerText ? `<div class="doc-header">${escapeHtml(layout.headerText)}</div>` : ''}
  ${htmlWithBreaks}
  ${layout.footerText ? `<div class="doc-footer">${escapeHtml(layout.footerText)}</div>` : ''}
</body>
</html>`;

  const htmlPath = path.join(tempDir, 'document.html');
  const pdfPath = path.join(tempDir, 'output.pdf');
  const userDataDir = path.join(tempDir, 'browser-profile');
  await fsp.writeFile(htmlPath, fullHtml, 'utf8');

  const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
  await execFileAsync(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--user-data-dir=${userDataDir}`,
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      fileUrl,
    ],
    { timeout: 45_000 }
  );

  if (!fs.existsSync(pdfPath)) {
    throw new Error('PDF rendering failed: output file was not generated.');
  }
  return fsp.readFile(pdfPath);
}

/**
 * Converts a DOCX file on disk to a real PDF Buffer and cleans up all temporary artifacts.
 */
export async function convertDocxToPdf(docxFilePath, originalName = 'document.docx') {
  const buffer = await fsp.readFile(docxFilePath);
  const zip = await validateDocxBuffer(buffer);
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'compressor-docx-'));

  try {
    let pdfBuffer = null;
    let engineUsed = '';

    if (process.env.DOCX_CONVERTER_URL) {
      pdfBuffer = await convertViaRemoteService(buffer, originalName);
      engineUsed = 'remote-libreoffice';
    } else {
      const sofficePath = findExistingExecutable(LIBREOFFICE_CANDIDATES);
      if (sofficePath) {
        const tempDocx = path.join(tempDir, 'input.docx');
        await fsp.writeFile(tempDocx, buffer);
        pdfBuffer = await convertViaLibreOffice(sofficePath, tempDocx, tempDir);
        engineUsed = 'libreoffice-headless';
      } else {
        const browserPath = findExistingExecutable(BROWSER_CANDIDATES);
        if (!browserPath) {
          throw new Error(
            'DOCX to PDF engine is not configured on this host. Set DOCX_CONVERTER_URL to a LibreOffice/Gotenberg service or install LibreOffice.'
          );
        }
        pdfBuffer = await convertViaOoxmlChromium(browserPath, buffer, zip, tempDir);
        engineUsed = 'ooxml-chromium';
      }
    }

    if (!pdfBuffer || pdfBuffer.length < 100 || pdfBuffer.subarray(0, 4).toString() !== '%PDF') {
      throw new Error('Generated output is not a valid PDF document.');
    }

    return { pdfBuffer, engineUsed };
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
