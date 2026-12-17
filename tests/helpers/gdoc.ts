import type { GdStructuralElement, GoogleDoc } from '../../scripts/lib/episode-parser.js';

type Run = { text: string; bold?: boolean; italic?: boolean };

export const h1 = (t: string): GdStructuralElement => ({
  paragraph: { paragraphStyle: { namedStyleType: 'HEADING_1' }, elements: [{ textRun: { content: `${t}\n` } }] },
});
export const p = (t: string | Run[]): GdStructuralElement => ({
  paragraph: {
    paragraphStyle: { namedStyleType: 'NORMAL_TEXT' },
    elements: (typeof t === 'string' ? [{ text: t }] : t).map((r, i, a) => ({
      textRun: { content: i === a.length - 1 ? `${r.text}\n` : r.text, textStyle: { bold: r.bold === true, italic: r.italic === true } },
    })),
  },
});
export const doc = (els: GdStructuralElement[], revisionId = 'synthetic-rev-1'): GoogleDoc => ({
  documentId: 'synthetic-fixture-document', revisionId, title: 'SYNTHETIC FIXTURE - not canon', body: { content: els },
});

/** A complete synthetic episode block (header + body). */
export const episode = (n: number, title: string, dateLine: string, location: string, body: Array<string | Run[]>): GdStructuralElement[] => [
  h1(`Episódio ${String(n).padStart(3, '0')}: ${title}`), p(dateLine), p(location), ...body.map((b) => p(b)),
];
