// Regenerates episodes-document.synthetic.json. Run: npx tsx tests/fixtures/synthetic/make.ts
import { writeFileSync } from 'node:fs';
import { doc, episode } from '../../helpers/gdoc.js';

const d = doc([
  ...episode(1, 'SINTÉTICO A', '15 de março de 2027, segunda-feira, 9h30', 'Local Sintético A.', ['Texto sintético com *ênfase*.', '10h15', 'Mais texto sintético.']),
  ...episode(2, 'SINTÉTICO B', '16 de março de 2027, terça-feira, 14h', 'Local Sintético B.', ['Outro texto sintético.']),
  ...episode(4, 'SINTÉTICO D', '18 de março de 2027, quinta-feira, 8h', 'Local Sintético D.', ['Episódio 3 ausente de propósito.']),
]);
writeFileSync(new URL('./episodes-document.synthetic.json', import.meta.url), JSON.stringify(d, null, 2) + '\n');
