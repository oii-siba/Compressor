export async function getPdfInfo(file) {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  return { pageCount: pdf.numPages };
}

export async function convertPdfToImages(file, format = 'png', onProgress, selectedPages = null) {
  const [pdfjsLib, { default: JSZip }] = await Promise.all([
    import('pdfjs-dist'),
    import('jszip'),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages = pdf.numPages;

  const pagesToRender =
    Array.isArray(selectedPages) && selectedPages.length > 0
      ? selectedPages.filter((p) => p >= 1 && p <= totalPages)
      : Array.from({ length: totalPages }, (_, i) => i + 1);

  if (!pagesToRender.length) {
    throw new Error('Select at least one valid PDF page to export.');
  }

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const baseName = file.name.replace(/\.pdf$/i, '');

  const pages = [];
  for (let idx = 0; idx < pagesToRender.length; idx++) {
    const pageNum = pagesToRender[idx];
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');

    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({ canvasContext: ctx, viewport }).promise;

    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), mime, 0.92)
    );
    canvas.width = 0;
    canvas.height = 0;

    pages.push({
      pageNumber: pageNum,
      name: `${baseName}-page-${pageNum}.${ext}`,
      size: blob.size,
      blob,
      downloadUrl: URL.createObjectURL(blob),
    });

    if (onProgress) {
      onProgress(Math.round(((idx + 1) / pagesToRender.length) * 100));
    }
  }

  if (pages.length === 1) {
    const single = pages[0];
    return {
      originalName: file.name,
      processedName: single.name,
      originalSize: file.size,
      finalSize: single.size,
      outputFormat: ext.toUpperCase(),
      downloadUrl: single.downloadUrl,
      pageCount: 1,
      pages,
    };
  }

  const zip = new JSZip();
  pages.forEach((p) => {
    zip.file(p.name, p.blob);
  });
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

  return {
    originalName: file.name,
    processedName: `${baseName}-${ext}-pages.zip`,
    originalSize: file.size,
    finalSize: zipBlob.size,
    outputFormat: `${ext.toUpperCase()} (ZIP)`,
    downloadUrl: URL.createObjectURL(zipBlob),
    pageCount: pages.length,
    pages,
  };
}
