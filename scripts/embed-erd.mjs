// Copies the generated Mermaid diagram into the README, between the ERD markers.
import { readFileSync, writeFileSync } from 'node:fs';

const START = '<!-- erd:start -->';
const END = '<!-- erd:end -->';

const diagram = readFileSync('assets/ERD.md', 'utf8').match(
  /```mermaid[\s\S]*?```/,
)?.[0];
const readme = readFileSync('README.md', 'utf8');
const start = readme.indexOf(START);
const end = readme.indexOf(END);

if (!diagram || start === -1 || end < start) {
  throw new Error('Missing Mermaid diagram or README ERD markers');
}

writeFileSync(
  'README.md',
  `${readme.slice(0, start + START.length)}\n\n${diagram}\n\n${readme.slice(end)}`,
);
