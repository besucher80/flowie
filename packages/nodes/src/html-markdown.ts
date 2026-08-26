import type { INodeType } from '@n8n-rebuild/shared';

type HtmlAction = 'markdownToHtml' | 'wrapHtml' | 'stripTags';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Minimal markdown subset: headings, bold, italic, code, links, paragraphs */
function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const joined = paragraph.join(' ');
    html.push(`<p>${inline(joined)}</p>`);
    paragraph = [];
  };

  const inline = (text: string): string =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
        '<a href="$2" rel="noopener noreferrer">$1</a>',
      );

  for (const line of lines) {
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    paragraph.push(line.trim());
  }

  flushParagraph();
  return html.join('\n');
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const htmlMarkdownNode: INodeType = {
  description: {
    displayName: 'HTML / Markdown',
    name: 'htmlMarkdown',
    group: ['transform'],
    description: 'Convert markdown ↔ HTML (minimal subset)',
    version: 1,
    defaults: { name: 'HTML / Markdown' },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Action',
        name: 'action',
        type: 'string',
        default: 'markdownToHtml',
        description: 'markdownToHtml | wrapHtml | stripTags',
      },
      {
        displayName: 'Input Field',
        name: 'inputField',
        type: 'string',
        default: 'content',
        required: true,
      },
      {
        displayName: 'Output Field',
        name: 'outputField',
        type: 'string',
        default: 'html',
      },
    ],
  },

  async execute(context) {
    const items = context.getInputData();

    const output = items.map((item, index) => {
      const action = String(
        context.getNodeParameter('action', index) ?? 'markdownToHtml',
      ) as HtmlAction;
      const inputField = String(context.getNodeParameter('inputField', index) ?? 'content');
      const outputField = String(context.getNodeParameter('outputField', index) ?? 'html');
      const raw = item.json[inputField];
      const text = raw == null ? '' : String(raw);

      let result: string;
      if (action === 'stripTags') {
        result = stripTags(text);
      } else if (action === 'wrapHtml') {
        result = `<!DOCTYPE html><html><body>${text}</body></html>`;
      } else {
        result = markdownToHtml(text);
      }

      return {
        json: {
          ...item.json,
          [outputField]: result,
        },
        binary: item.binary,
      };
    });

    return [output];
  },
};
