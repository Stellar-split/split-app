import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type ExportFormat = 'html' | 'markdown' | 'text';

export interface RichTextEditorProps {
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  className?: string;
  'aria-label'?: string;
}

export interface RichTextEditorHandle {
  getHTML: () => string;
  getMarkdown: () => string;
  getText: () => string;
  exportContent: (format: ExportFormat) => string;
  focus: () => void;
}

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'div',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'a',
  'blockquote',
  'code',
  'pre',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'title', 'target', 'rel']),
};

const SAFE_URL_RE = /^(https?:|mailto:|tel:|\/|#)/i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === 3) {
    return doc.createTextNode(node.textContent ?? '');
  }
  if (node.nodeType !== 1) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
    return null;
  }

  const children: Node[] = [];
  el.childNodes.forEach((child) => {
    const sanitized = sanitizeNode(child, doc);
    if (sanitized) children.push(sanitized);
  });

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    children.forEach((c) => frag.appendChild(c));
    return frag;
  }

  const clean = doc.createElement(tag);
  const allowed = ALLOWED_ATTRS[tag];
  if (allowed) {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (!allowed.has(name)) return;
      if (name === 'href') {
        const href = attr.value.trim();
        if (!SAFE_URL_RE.test(href)) return;
        clean.setAttribute('href', href);
        return;
      }
      clean.setAttribute(name, attr.value);
    });
  }
  children.forEach((c) => clean.appendChild(c));
  return clean;
}

export function sanitizeHtml(html: string): string {
  if (!html) return '';
  if (typeof document === 'undefined') {
    return html.replace(/<script[\s\S]*?<\/script>/gi, '');
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const container = parsed.body.firstElementChild;
  if (!container) return '';
  const out = parsed.createElement('div');
  container.childNodes.forEach((child) => {
    const sanitized = sanitizeNode(child, parsed);
    if (sanitized) out.appendChild(sanitized);
  });
  return out.innerHTML;
}

function htmlToText(html: string): string {
  if (!html) return '';
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const container = doc.body.firstElementChild;
  if (!container) return '';
  const blocks: string[] = [];
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent ?? '';
    if (node.nodeType !== 1) return '';
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    const inner = Array.from(el.childNodes).map(walk).join('');
    if (tag === 'li') return `- ${inner}\n`;
    if (['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre'].includes(tag)) {
      return `${inner}\n`;
    }
    return inner;
  };
  container.childNodes.forEach((child) => {
    const text = walk(child);
    if (text.trim()) blocks.push(text);
  });
  return blocks.join('').replace(/\n{3,}/g, '\n\n').trim();
}

function htmlToMarkdown(html: string): string {
  if (!html) return '';
  if (typeof document === 'undefined') {
    return htmlToText(html);
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const container = doc.body.firstElementChild;
  if (!container) return '';

  const walk = (node: Node): string => {
    if (node.nodeType === 3) return node.textContent ?? '';
    if (node.nodeType !== 1) return '';
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(walk).join('');
    switch (tag) {
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        return inner ? `**${inner}**` : '';
      case 'em':
      case 'i':
        return inner ? `*${inner}*` : '';
      case 'u':
        return inner ? `<u>${inner}</u>` : '';
      case 'h1':
        return `# ${inner}\n\n`;
      case 'h2':
        return `## ${inner}\n\n`;
      case 'h3':
        return `### ${inner}\n\n`;
      case 'h4':
        return `#### ${inner}\n\n`;
      case 'h5':
        return `##### ${inner}\n\n`;
      case 'h6':
        return `###### ${inner}\n\n`;
      case 'blockquote':
        return `${inner
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n')}\n\n`;
      case 'code':
        return `\`${inner}\``;
      case 'pre':
        return `\`\`\`\n${inner}\n\`\`\`\n\n`;
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        return `[${inner}](${href})`;
      }
      case 'ul':
        return `${Array.from(el.children)
          .map((li) => `- ${Array.from(li.childNodes).map(walk).join('').trim()}`)
          .join('\n')}\n\n`;
      case 'ol':
        return `${Array.from(el.children)
          .map((li, idx) => `${idx + 1}. ${Array.from(li.childNodes).map(walk).join('').trim()}`)
          .join('\n')}\n\n`;
      case 'p':
      case 'div':
        return `${inner}\n\n`;
      default:
        return inner;
    }
  };

  return Array.from(container.childNodes)
    .map(walk)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const RichTextEditor = React.forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  function RichTextEditor(
    { value = '', onChange, placeholder = 'Write something…', readOnly = false, className = '', ...rest },
    ref,
  ) {
    const editorRef = useRef<HTMLDivElement | null>(null);
    const [exportFormat, setExportFormat] = useState<ExportFormat>('html');
    const [showExport, setShowExport] = useState(false);
    const lastValueRef = useRef<string | null>(null);

    const sanitizedValue = useMemo(() => sanitizeHtml(value), [value]);

    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      if (lastValueRef.current === sanitizedValue) return;
      if (el.innerHTML !== sanitizedValue) {
        el.innerHTML = sanitizedValue;
      }
      lastValueRef.current = sanitizedValue;
    }, [sanitizedValue]);

    const emitChange = useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      const html = sanitizeHtml(el.innerHTML);
      lastValueRef.current = html;
      onChange?.(html);
    }, [onChange]);

    const exec = useCallback(
      (command: string, arg?: string) => {
        if (readOnly) return;
        const el = editorRef.current;
        if (!el) return;
        el.focus();
        if (typeof document !== 'undefined' && typeof document.execCommand === 'function') {
          document.execCommand(command, false, arg);
          emitChange();
        }
      },
      [emitChange, readOnly],
    );

    const handleInput = useCallback(() => {
      emitChange();
    }, [emitChange]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLDivElement>) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
          e.preventDefault();
          exec('bold');
        } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
          e.preventDefault();
          exec('italic');
        } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'u') {
          e.preventDefault();
          exec('underline');
        }
      },
      [exec],
    );

    const handleLink = useCallback(() => {
      if (readOnly) return;
      const url = typeof window !== 'undefined' ? window.prompt('Enter URL') : null;
      if (!url) return;
      const trimmed = url.trim();
      if (!SAFE_URL_RE.test(trimmed)) return;
      exec('createLink', trimmed);
    }, [exec, readOnly]);

    const getHTML = useCallback(() => {
      const el = editorRef.current;
      return sanitizeHtml(el ? el.innerHTML : sanitizedValue);
    }, [sanitizedValue]);

    const getText = useCallback(() => htmlToText(getHTML()), [getHTML]);
    const getMarkdown = useCallback(() => htmlToMarkdown(getHTML()), [getHTML]);

    const exportContent = useCallback(
      (format: ExportFormat) => {
        if (format === 'html') return getHTML();
        if (format === 'markdown') return getMarkdown();
        return getText();
      },
      [getHTML, getMarkdown, getText],
    );

    React.useImperativeHandle(
      ref,
      () => ({
        getHTML,
        getMarkdown,
        getText,
        exportContent,
        focus: () => editorRef.current?.focus(),
      }),
      [getHTML, getMarkdown, getText, exportContent],
    );

    const toolbarButtons: Array<{ label: string; title: string; command: string; arg?: string }> = [
      { label: 'B', title: 'Bold', command: 'bold' },
      { label: 'I', title: 'Italic', command: 'italic' },
      { label: 'U', title: 'Underline', command: 'underline' },
      { label: 'H1', title: 'Heading 1', command: 'formatBlock', arg: 'h1' },
      { label: 'H2', title: 'Heading 2', command: 'formatBlock', arg: 'h2' },
      { label: 'H3', title: 'Heading 3', command: 'formatBlock', arg: 'h3' },
      { label: '• List', title: 'Bulleted list', command: 'insertUnorderedList' },
      { label: '1. List', title: 'Numbered list', command: 'insertOrderedList' },
      { label: '❝', title: 'Blockquote', command: 'formatBlock', arg: 'blockquote' },
    ];

    const exported = showExport ? exportContent(exportFormat) : '';

    return (
      <div className={`rich-text-editor ${className}`.trim()} data-testid="rich-text-editor">
        <div className="rich-text-editor__toolbar" role="toolbar" aria-label="Formatting toolbar">
          {toolbarButtons.map((btn) => (
            <button
              key={btn.title}
              type="button"
              title={btn.title}
              aria-label={btn.title}
              disabled={readOnly}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec(btn.command, btn.arg)}
            >
              {btn.label}
            </button>
          ))}
          <button
            type="button"
            title="Insert link"
            aria-label="Insert link"
            disabled={readOnly}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleLink}
          >
            Link
          </button>
          <span className="rich-text-editor__export-controls">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
            >
              <option value="html">HTML</option>
              <option value="markdown">Markdown</option>
              <option value="text">Plain text</option>
            </select>
            <button
              type="button"
              aria-label="Export"
              onClick={() => setShowExport((s) => !s)}
            >
              Export
            </button>
          </span>
        </div>

        <div
          ref={editorRef}
          className="rich-text-editor__content"
          contentEditable={!readOnly}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={rest['aria-label'] ?? 'Rich text editor'}
          data-placeholder={placeholder}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          style={{ minHeight: 120, border: '1px solid #ccc', padding: 8 }}
        />

        {showExport && (
          <textarea
            className="rich-text-editor__export-output"
            aria-label="Exported content"
            readOnly
            value={exported}
            rows={6}
            style={{ width: '100%', marginTop: 8 }}
          />
        )}
      </div>
    );
  },
);

export default RichTextEditor;