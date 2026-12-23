// Opsional untuk antrean sebelum transaksi ganda. Tentukan GCLOUD_PROJECT dan tanggal.
//   cd functions && npm install
//   npx firebase login   (atau: gcloud auth application-default login)
//   node backfill-public-queues.js YYYY-MM-DD
const admin = require('firebase-admin');
const { toPublicQueue } = require('./lib');

const projectId = process.env.GCLOUD_PROJECT;
const day = process.argv[2];
if (!projectId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
  throw new Error('Tentukan GCLOUD_PROJECT dan tanggal kunjungan YYYY-MM-DD.');
}
admin.initializeApp({ projectId });
const db = admin.firestore();

(async () => {
  const snap = await db.collection('queues').where('visitDate', '==', day).get();
  let n = 0;
  for (const d of snap.docs) {
    const ref = db.collection('public_queues').doc(d.id);
    const created = await db.runTransaction(async tx => {
      if ((await tx.get(ref)).exists) return false;
      const source = (await tx.get(d.ref)).data();
      if (!source || source.visitDate !== day) return false;
      const board = toPublicQueue(source);
      board.queueOrder ??= board.sequenceNumber;
      board.callCount ??= 0;
      if (!/^[a-zA-Z0-9]{20}$/.test(d.id) || !/^[A-E]-[0-9]{3,9}$/.test(board.queueNumber) ||
          typeof board.queueNumber !== 'string' ||
          !['poli_umum', 'poli_gigi', 'kia', 'lansia', 'poli_lainnya'].includes(board.serviceId) ||
          !['WAITING', 'CALLED', 'SERVING', 'COMPLETED'].includes(board.status) ||
          ![board.queueOrder, board.sequenceNumber, board.callCount].every(Number.isSafeInteger) ||
          board.queueOrder < 1 || board.sequenceNumber < 1 || board.callCount < 0) {
        throw new Error('Format antrean lama tidak didukung. Periksa dokumen sebelum melanjutkan.');
      }
      tx.create(ref, board);
      return true;
    });
    if (created) n += 1;
  }
  console.log(`Selesai: ${n} antrean disalin ke public_queues.`);
})().catch((e) => { console.error(e); process.exit(1); });
