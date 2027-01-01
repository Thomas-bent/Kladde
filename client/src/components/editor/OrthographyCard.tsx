import { useMemo } from 'react';
import { CheckCircle2, SpellCheck, Wand2 } from 'lucide-react';
import { analyzeOrthography, type OrthographyIssue, type OrthographyKind } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';

const KIND_LABELS: Record<OrthographyKind, string> = {
  duplicateWord: 'Doppeltes Wort',
  doubleSpace: 'Doppelleerzeichen',
  spaceBeforePunct: 'Leerzeichen vor Satzzeichen',
  missingSpaceAfterPunct: 'Leerzeichen fehlt',
  unclosedPair: 'Paarung offen',
  obsoleteSpelling: 'Alte Rechtschreibung',
  mixedQuotes: 'Anführungszeichen'
};

function formatSnippet(issue: OrthographyIssue): string {
  if (issue.kind === 'doubleSpace') {
    return `${issue.text.length} Leerzeichen → 1 Leerzeichen`;
  }
  if (issue.kind === 'spaceBeforePunct') {
    return 'Überflüssiges Leerzeichen entfernen';
  }
  if (issue.kind === 'missingSpaceAfterPunct') {
    return `„${issue.text}“ → „${issue.text}␣“`;
  }
  const shortened = issue.text.length > 42 ? `${issue.text.slice(0, 42)}…` : issue.text;
  if (issue.autoFixable && issue.replacement !== undefined) {
    return `„${shortened}“ → „${issue.replacement}“`;
  }
  return `„${shortened}“`;
}

interface OrthographyCardProps {
  onJumpToRange: (from: number, to: number) => void;
  onApplyReplacement?: (offset: number, length: number, replacement: string) => void;
}

export function OrthographyCard({ onJumpToRange, onApplyReplacement }: OrthographyCardProps) {
  const { activeScene, project } = useProjectStore();
  const text = activeScene?.plainText ?? '';
  const language = project?.language === 'en' ? 'en' : 'de';

  const issues = useMemo(() => analyzeOrthography(text, language), [text, language]);

  const fixableIssues = useMemo(
    () =>
      issues.filter(
        (issue): issue is OrthographyIssue & { replacement: string } =>
          issue.autoFixable && issue.replacement !== undefined
      ),
    [issues]
  );

  const applyAllFixes = () => {
    if (!onApplyReplacement || fixableIssues.length === 0) return;

    // Apply non-overlapping replacements from highest offset to lowest so earlier offsets never shift
    const sorted = [...fixableIssues].sort((a, b) => b.from - a.from || b.to - a.to);
    let minAppliedFrom = Number.POSITIVE_INFINITY;
    for (const issue of sorted) {
      if (issue.to > minAppliedFrom) continue;
      onApplyReplacement(issue.from, issue.to - issue.from, issue.replacement);
      minAppliedFrom = issue.from;
    }
  };

  return (
    <div className="readability-card" style={{ gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--text-secondary)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5
          }}
        >
          <SpellCheck size={13} color="var(--accent)" />
          Typografie &amp; Tippfehler (Offline)
        </span>
        {issues.length === 0 ? (
          <span
            className="badge"
            style={{
              background: 'var(--success-soft)',
              color: 'var(--success)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3
            }}
          >
            <CheckCircle2 size={11} />
            Alles sauber
          </span>
        ) : (
          <span
            className="badge"
            style={{
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            {issues.length}
          </span>
        )}
      </div>

      {issues.length > 0 && (
        <>
          {onApplyReplacement && fixableIssues.length >= 2 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ justifyContent: 'center', fontSize: 11 }}
              onClick={applyAllFixes}
            >
              <Wand2 size={12} />
              Alle {fixableIssues.length} automatisch beheben
            </button>
          )}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              maxHeight: 240,
              overflowY: 'auto'
            }}
          >
            {issues.map((issue) => (
              <div
                key={issue.id}
                role="button"
                tabIndex={0}
                className="style-hit-item"
                style={{
                  textAlign: 'left',
                  borderLeft: `3px solid ${issue.autoFixable ? 'var(--accent)' : 'var(--danger)'}`
                }}
                onClick={() => onJumpToRange(issue.from, issue.to)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onJumpToRange(issue.from, issue.to);
                  }
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 600, fontSize: 11.5, color: 'var(--text-primary)' }}>
                    {formatSnippet(issue)}
                  </span>
                  <span style={{ fontSize: 9.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {KIND_LABELS[issue.kind]}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{issue.message}</div>
                {onApplyReplacement && issue.autoFixable && issue.replacement !== undefined && (
                  <div style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ height: 21, fontSize: 10.5, padding: '0 7px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyReplacement(issue.from, issue.to - issue.from, issue.replacement!);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      Beheben
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
