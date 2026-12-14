import JSZip from 'jszip';
import { buildSandboxDoc } from '../data/initialAnimations';

export function toComponentFileName(title) {
  const words = String(title || '')
    .trim()
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .split(/[\s-_]+/)
    .filter(Boolean);

  if (words.length === 0) return 'VaultComponent';

  return words
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function buildReadmeMarkdown(item) {
  const baseName = toComponentFileName(item?.title);
  const title = item?.title?.trim() || baseName;
  const category = item?.category?.trim() || 'Components';
  const deps = item?.dependencies?.trim();
  const hasCss = Boolean(item?.cssCode?.trim());
  const description =
    item?.description?.trim() ||
    'Belum ada keterangan cara kustomisasi untuk komponen ini.';

  const installBlock = deps
    ? `\`\`\`bash\nnpm install ${deps}\n\`\`\``
    : '- Tanpa dependensi eksternal (Pure CSS / React)';

  const cssImportLine = hasCss ? `import './${baseName}.css';\n` : '';

  return `# ${title}

- **Kategori:** ${category}
- **Sumber:** RazorHook Animation Vault

## 1. Instalasi Dependensi
${installBlock}

## 2. Contoh Impor Komponen
\`\`\`jsx
import ${baseName} from './${baseName}';
${cssImportLine}\`\`\`

## 3. Keterangan & Panduan Kustomisasi
${description}
`;
}

export function getTabDownloadMeta(item, activeTab) {
  const baseName = toComponentFileName(item?.title);

  switch (activeTab) {
    case 'jsx':
      return { ext: '.jsx', filename: `${baseName}.jsx` };
    case 'css':
      return { ext: '.css', filename: `${baseName}.css` };
    case 'html':
      return { ext: '.html', filename: `${baseName}.html` };
    case 'guide':
    default:
      return { ext: '.md', filename: `${baseName}-panduan.md` };
  }
}

export function downloadSingleTabFile(item, activeTab, previewBg = '#F5F5F5') {
  if (!item) return;
  const { filename } = getTabDownloadMeta(item, activeTab);

  let content = '';
  let mimeType = 'text/plain;charset=utf-8';

  if (activeTab === 'jsx') {
    content =
      item.componentCode?.trim() ||
      '// Belum ada kode JSX untuk komponen ini\n';
    mimeType = 'text/javascript;charset=utf-8';
  } else if (activeTab === 'css') {
    content =
      item.cssCode?.trim() ||
      '/* Tidak ada kode CSS terpisah untuk komponen ini */\n';
    mimeType = 'text/css;charset=utf-8';
  } else if (activeTab === 'html') {
    content = buildSandboxDoc(item, previewBg);
    mimeType = 'text/html;charset=utf-8';
  } else {
    content = buildReadmeMarkdown(item);
    mimeType = 'text/markdown;charset=utf-8';
  }

  const blob = new Blob([content], { type: mimeType });
  triggerBlobDownload(blob, filename);
}

export async function downloadComponentZip(item, previewBg = '#F5F5F5') {
  if (!item) return;

  const baseName = toComponentFileName(item.title);
  const zip = new JSZip();

  if (item.componentCode?.trim()) {
    zip.file(`${baseName}.jsx`, `${item.componentCode.trim()}\n`);
  }

  if (item.cssCode?.trim()) {
    zip.file(`${baseName}.css`, `${item.cssCode.trim()}\n`);
  }

  zip.file('preview.html', buildSandboxDoc(item, previewBg));
  zip.file('README.md', buildReadmeMarkdown(item));

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${baseName}.zip`);
}