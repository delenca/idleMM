import fs from 'node:fs';

const source = fs.readFileSync('N.js', 'utf8');
const start = source.indexOf('q._customBlock_Teleport = function (e) {');
if (start < 0) throw new Error('teleport function not found');

let depth = 0;
let end = start;
let seenBrace = false;
for (let i = start; i < source.length; i++) {
    if (source[i] === '{') {
        depth++;
        seenBrace = true;
    } else if (source[i] === '}') {
        depth--;
        if (seenBrace && depth === 0) {
            end = i + 1;
            break;
        }
    }
}
const fn = source.slice(start, end);
console.log('Length:', fn.length);
console.log(fn.replace(/,\s+/g, ',\n'));
