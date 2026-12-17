/**
 * Writes src/components/structure/molstar-dark.css: the colors of Mol*'s own dark theme, applied only in the dark mode of
 * the site. Mol* has a complete stylesheet per theme, so only the declarations that differ from the default one are kept.
 * Run it again after updating molstar: node scripts/build_molstar_dark.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const folder = 'node_modules/molstar/build/viewer';
const key = rule => {
  const around = [];
  for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) around.push(`@${p.name} ${p.params}`);
  return [...around, rule.selector].join(' | ');
};
const read = file => {
  const rules = [];
  postcss.parse(readFileSync(`${folder}/${file}`, 'utf8')).walkRules(rule => {
    if (!/keyframes/.test(rule.parent.name ?? '')) rules.push(rule);
  });
  return rules;
};

const light = read('molstar.css');
const dark = read('theme/dark.css');
if (light.length !== dark.length || light.some((rule, i) => key(rule) !== key(dark[i]))) {
  throw new Error('The two Mol* themes no longer have the same rules');
}

const out = postcss.root();
dark.forEach((rule, i) => {
  const before = new Set(light[i].nodes.map(String));
  const changed = rule.nodes.filter(node => node.type === 'decl' && !before.has(String(node)));
  if (!changed.length) return;
  let copy = postcss.rule({ selectors: rule.selectors.map(s => `.dark ${s}`) });
  changed.forEach(node => copy.append(node.clone()));
  for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
    copy = postcss.atRule({ name: p.name, params: p.params, nodes: [copy] });
  }
  out.append(copy);
});

const note = '/* Made by scripts/build_molstar_dark.mjs from the dark theme of Mol* (MIT license). Do not edit. */\n';
writeFileSync('src/components/structure/molstar-dark.css', `${note}${out.toString()}\n`);
console.log(`${out.nodes.length} of ${dark.length} rules differ`);
