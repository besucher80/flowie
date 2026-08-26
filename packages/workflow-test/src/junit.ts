import type { CaseResult } from './types.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function toJUnitXml(suiteName: string, results: CaseResult[]): string {
  const failures = results.filter((r) => !r.passed).length;
  const time = (results.reduce((sum, r) => sum + r.durationMs, 0) / 1000).toFixed(3);
  const cases = results
    .map((r) => {
      const caseTime = (r.durationMs / 1000).toFixed(3);
      if (r.passed) {
        return `    <testcase name="${escapeXml(r.id)}" classname="${escapeXml(suiteName)}" time="${caseTime}" />`;
      }
      const message = escapeXml(r.errors.join('; '));
      return `    <testcase name="${escapeXml(r.id)}" classname="${escapeXml(suiteName)}" time="${caseTime}">
      <failure message="${message}">${message}</failure>
    </testcase>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="${escapeXml(suiteName)}" tests="${results.length}" failures="${failures}" time="${time}">
${cases}
</testsuite>
`;
}
