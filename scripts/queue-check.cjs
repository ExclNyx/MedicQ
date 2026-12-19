// Jalankan repository yang dipakai dashboard dengan snapshot Firestore sintetis.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const today = '2026-12-19';
const rows = Array.from({ length: 3000 }, (_, i) => ({
  id: String(i),
  visitDate: i < 100 ? today : '2026-12-18',
  serviceId: 'poli_umum',
  status: i % 2 ? 'WAITING' : 'COMPLETED',
  sequenceNumber: 3000 - i,
}));
let converted = 0;
let active = 0;
const firestore = {
  collection: (_, name) => name,
  where: (key, op, value) => ({ key, op, value }),
  query: (name, ...filters) => ({ name, filters }),
  onSnapshot({ name, filters }, callback) {
    assert.equal(name, 'queues');
    const docs = rows.filter(row => filters.every(({ key, op, value }) => {
      assert.equal(op, '==');
      return row[key] === value;
    })).map(row => ({ id: row.id, data: () => row }));
    active++;
    callback({ docs });
    return () => active--;
  },
};
const firebase = {
  Collections: { QUEUES: 'queues' },
  getTodayString: () => today,
  fromFirestore: row => { converted++; return { ...row }; },
};
const source = fs.readFileSync('src/services/queue.repository.ts', 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const repository = {};
const modules = { 'firebase/firestore': firestore, '@/services/firebase': firebase };
new Function('exports', 'require', outputText)(repository, name => modules[name]);
for (let i = 0; i < 10; i++) {
  const stop = repository.queueRepository.listenAllByServiceToday('poli_umum', items => {
    assert.equal(items.length, 100);
    assert.ok(items.every((item, j) => item.visitDate === today && item.sequenceNumber === 2901 + j));
  });
  stop();
}
console.log({ snapshots: 10, converted, active });
assert.equal(active, 0);
assert.equal(converted, 1000, 'Hanya dokumen hari ini yang perlu dikonversi');
