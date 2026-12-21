import type { ProjectMeta, SceneDocument, TipTapNode } from '@kladde/shared';

export interface MarkdownExportOptions {
  includeFrontmatter: boolean;
  includeSceneTitles: boolean;
  chapterIds?: string[];
}

function renderInline(node: TipTapNode): string {
  if (node.type === 'text') {
    let text = node.text ?? '';
    for (const mark of node.marks ?? []) {
      if (mark.type === 'bold') text = `**${text}**`;
      else if (mark.type === 'italic') text = `*${text}*`;
      else if (mark.type === 'strike') text = `~~${text}~~`;
      else if (mark.type === 'underline') text = `<u>${text}</u>`;
    }
    return text;
  }
  if (node.type === 'hardBreak') return '  \n';
  return (node.content ?? []).map(renderInline).join('');
}

function tipTapToMarkdown(doc: TipTapNode): string {
  const blocks: string[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === 'paragraph') {
      blocks.push(renderInline(node));
    } else if (node.type === 'heading') {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)));
      blocks.push(`${'#'.repeat(level)} ${renderInline(node)}`);
    } else if (node.type === 'blockquote') {
      const inner = (node.content ?? []).map((c) => `> ${renderInline(c)}`).join('\n');
      blocks.push(inner);
    } else if (node.type === 'horizontalRule') {
      blocks.push('* * *');
    } else if (node.type === 'bulletList') {
      const items = (node.content ?? []).map((item) => `- ${(item.content ?? []).map(renderInline).join(' ')}`);
      blocks.push(items.join('\n'));
    } else if (node.type === 'orderedList') {
      const items = (node.content ?? []).map((item, i) => `${i + 1}. ${(item.content ?? []).map(renderInline).join(' ')}`);
      blocks.push(items.join('\n'));
    }
  }
  return blocks.filter((b) => b.length > 0).join('\n\n');
}

export function generateMarkdown(
  project: ProjectMeta,
  scenesById: Record<string, SceneDocument>,
  options: MarkdownExportOptions
): string {
  const parts: string[] = [];

  if (options.includeFrontmatter) {
    parts.push(
      [
        '---',
        `title: "${project.title.replace(/"/g, '\\"')}"`,
        project.subtitle ? `subtitle: "${project.subtitle.replace(/"/g, '\\"')}"` : null,
        project.author ? `author: "${project.author.replace(/"/g, '\\"')}"` : null,
        `language: ${project.language}`,
        project.genre ? `genre: "${project.genre.replace(/"/g, '\\"')}"` : null,
        `exportedAt: ${new Date().toISOString()}`,
        '---'
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  const chapters =
    options.chapterIds && options.chapterIds.length > 0
      ? project.chapters.filter((ch) => options.chapterIds!.includes(ch.id))
      : project.chapters;

  for (const ch of chapters) {
    parts.push(`# ${ch.title}`);
    ch.scenes.forEach((sc, idx) => {
      if (idx > 0) parts.push('* * *');
      if (options.includeSceneTitles) {
        parts.push(`## ${sc.title}`);
      }
      const doc = scenesById[sc.id];
      if (doc) {
        const md = tipTapToMarkdown(doc.content);
        if (md) parts.push(md);
      }
    });
  }

  return parts.join('\n\n') + '\n';
}
