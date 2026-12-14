import { toComponentFileName } from './downloadAnimation';

export function buildConfiguredCode(item) {
  const savedUsage = item?.usageCode?.trim();
  if (savedUsage) return savedUsage;

  const tagName = toComponentFileName(item?.title);
  return `import ${tagName} from './${tagName}';\n\n<${tagName} />`;
}

export function buildCombinedComponentSource(item) {
  const tagName = toComponentFileName(item?.title);
  const jsx = item?.componentCode?.trim() || '';
  const css = item?.cssCode?.trim() || '';

  if (jsx && css) {
    return `${jsx}\n\n\n/* ---- ${tagName}.css ---- */\n${css}`;
  }

  if (jsx) return jsx;
  if (css) return `/* ---- ${tagName}.css ---- */\n${css}`;

  return '// Belum ada kode sumber untuk komponen ini.';
}

export function buildReactBitsPrompt(item) {
  const tagName = toComponentFileName(item?.title);
  const rawDeps = item?.dependencies?.trim() || '';
  const hasDeps = rawDeps !== '' && rawDeps.toLowerCase() !== 'none';
  const usageExample = buildConfiguredCode(item);
  const propsTable = item?.propsTable?.trim() || '';
  const jsx =
    item?.componentCode?.trim() || '// Belum ada kode JSX untuk komponen ini';
  const css = item?.cssCode?.trim() || '';

  const sections = [
    `## Integrate the <${tagName} /> component from React Bits`,
    '',
    'You are helping integrate an open-source React component into an existing application.',
    '',
    `### Component: ${tagName}`,
    '### Variant: JavaScript + CSS'
  ];

  if (hasDeps) {
    sections.push(`### Dependencies: ${rawDeps}`);
  }

  sections.push('', '---', '', '### Usage Example', '```jsx', usageExample, '```');

  if (propsTable) {
    sections.push('', '### Props', propsTable);
  }

  sections.push('', '### Full Component Source', '```jsx', jsx, '```');

  if (css) {
    sections.push('', '### Component CSS', '```css', css, '```');
  }

  sections.push(
    '',
    '### Integration Instructions',
    '1. Install any listed dependencies.',
    '2. Copy the component source into the appropriate directory in the project.',
    '3. Import the CSS file alongside the component.',
    '4. Import and render the component using the usage example above as a starting point.',
    '5. Adjust props as needed for the specific use case — refer to the props table for all available options.',
    '',
    '### More from React Bits',
    'The full library index, including everything reactbits.dev offers, is at https://reactbits.dev/llms.txt — fetch it if this component is not the right fit or the project needs more pieces.'
  );

  return sections.join('\n');
}

export function parseReactBitsPrompt(rawPrompt) {
  const text = String(rawPrompt || '').trim();
  if (!text) return null;

  const result = {};

  // 1. Nama Komponen -> ubah PascalCase menjadi judul rapi (misal: AccordionGallery -> Accordion Gallery)
  const compMatch =
    text.match(/^#{2,3}\s*Component:\s*([^\r\n]+)/im) ||
    text.match(/Integrate the\s*<([A-Za-z0-9_]+)\s*\/?>/i);
  if (compMatch?.[1]) {
    const rawName = compMatch[1].trim();
    result.title = rawName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  }

  // 2. Dependencies
  const depsMatch = text.match(/^#{2,3}\s*Dependencies:\s*([^\r\n]+)/im);
  if (depsMatch?.[1]) {
    const depsVal = depsMatch[1].trim();
    result.dependencies = depsVal.toLowerCase() === 'none' ? '' : depsVal;
  }

  // 3. Usage Example (Configured Code)
  const usageMatch = text.match(
    /###\s*Usage Example[^\n]*\r?\n+```[a-zA-Z]*\r?\n([\s\S]*?)\r?\n```/i
  );
  if (usageMatch?.[1]) {
    result.usageCode = usageMatch[1].trim();
  }

  // 4. Tabel Props Markdown
  const propsMatch = text.match(
    /###\s*Props[^\n]*\r?\n+([\s\S]*?)(?=\r?\n+###\s|$)/i
  );
  if (propsMatch?.[1]) {
    result.propsTable = propsMatch[1].trim();
  }

  // 5. Full Component Source (JSX)
  const jsxMatch = text.match(
    /###\s*Full Component Source[^\n]*\r?\n+```[a-zA-Z]*\r?\n([\s\S]*?)\r?\n```/i
  );
  if (jsxMatch?.[1]) {
    result.componentCode = jsxMatch[1].trim();
  }

  // 6. Component CSS
  const cssMatch = text.match(
    /###\s*Component CSS[^\n]*\r?\n+```css\r?\n([\s\S]*?)\r?\n```/i
  );
  if (cssMatch?.[1]) {
    result.cssCode = cssMatch[1].trim();
  }

  return Object.keys(result).length > 0 ? result : null;
}