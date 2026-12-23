// Пояснения к ходам: путь | текст -> data/open/text.json по ключу позиции
import fs from 'node:fs';
(0, eval)(fs.readFileSync('js/vendor.js', 'utf8') + ';globalThis.Vendor=Vendor'); (0, eval)(fs.readFileSync('js/core.js', 'utf8'));
const { Chess } = globalThis.Vendor, C = globalThis.Core, o = {}; let bad = 0;
for (const l of fs.readFileSync('tools/text.txt', 'utf8').split('\n')) { if (!l.trim() || l[0] === '#') continue; const [p, t] = l.split(' | '), c = new Chess(); try { for (const m of p.trim().split(/\s+/)) c.move(m); } catch (e) { console.log('НЕ ХОД', p, e.message); bad++; continue; } o[C.bookKey(c.fen())] = t.trim(); }
fs.writeFileSync('data/open/text.json', JSON.stringify(o)); console.log('пояснений', Object.keys(o).length, 'ошибок', bad);
