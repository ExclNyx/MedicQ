// Jalankan SEKALI setelah deploy, untuk antrean yang dibuat SEBELUM server aktif.
//   cd functions && npm install
//   npx firebase login   (atau: gcloud auth application-default login)
//   node backfill-public-queues.js
const admin = require('firebase-admin');
const { toPublicQueue } = require('./lib');

admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'medicq' });
const db = admin.firestore();

(async () => {
  const snap = await db.collection('queues').get();
  let n = 0;
  for (const d of snap.docs) {
    await db.collection('public_queues').doc(d.id).set(toPublicQueue(d.data()));
    n += 1;
  }
  console.log(`Selesai: ${n} antrean disalin ke public_queues.`);
})().catch((e) => { console.error(e); process.exit(1); });
