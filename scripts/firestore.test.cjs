// Hanya untuk Firestore Emulator. Tidak ada kredensial atau akses ke proyek sungguhan.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase/app');
const service = require('./load-service.cjs');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc, serverTimestamp, setLogLevel } = require('firebase/firestore');

test('Aturan akun, profil, pendaftaran, dan antrean pasien', async t => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host ?? '', /^(localhost|127\.0\.0\.1):\d+$/);
  setLogLevel('silent');
  const client = uid => {
    const app = initializeApp({ projectId: 'demo-medicq' }, uid || 'guest');
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    connectFirestoreEmulator(db, host.split(':')[0], Number(host.split(':')[1]), uid ? { mockUserToken: { sub: uid } } : {});
    return db;
  };
  const uid = 'patient-' + Date.now();
  const db = client(uid);
  const other = client('other-' + uid);
  const denied = { code: 'permission-denied' };
  const user = doc(db, 'users', uid);
  const stamp = serverTimestamp();
  const account = { displayName: 'Pasien Uji', email: 'tes@example.invalid', createdAt: stamp };
  await assert.rejects(setDoc(user, { ...account, role: 'admin' }), denied);
  await setDoc(user, { ...account, role: 'patient' });
  await updateDoc(user, { displayName: 'Pasien Tes', pushToken: 'token-uji' });
  await assert.rejects(updateDoc(user, { role: 'staff' }), denied);
  const patient = doc(db, 'patients', uid);
  const profile = {
    nik: '0000000000000000', fullName: 'Pasien Tes', medicalRecordNumber: 'RM-000',
    address: 'Alamat uji', phoneNumber: '08000000000', gender: 'female',
    dateOfBirth: new Date('2001-01-01'), createdAt: stamp, updatedAt: stamp,
  };
  await assert.rejects(setDoc(patient, { ...profile, isVerified: true }), denied);
  await setDoc(patient, { ...profile, isVerified: false });
  await updateDoc(patient, { address: 'Alamat berikutnya', updatedAt: stamp });
  await assert.rejects(getDoc(doc(other, 'patients', uid)), denied);
  await assert.rejects(updateDoc(patient, { isVerified: true, updatedAt: stamp }), denied);
  const reg = doc(db, 'registrations', '2026-12-19_' + uid + '_0');
  const data = {
    patientId: uid, patientName: 'Pasien Tes', visitDate: '2026-12-19', status: 'REGISTRATION_PENDING',
    complaints: [], complaintNote: '', staffId: null, serviceId: null, serviceName: null,
    queueId: null, isManual: false, createdAt: stamp, updatedAt: stamp,
  };
  await assert.rejects(setDoc(reg, { ...data, queueId: 'uji' }), denied);
  await setDoc(reg, data);
  await assert.rejects(setDoc(reg, { ...data, patientName: 'Nama berbeda' }), denied);
  await assert.rejects(getDoc(doc(other, 'registrations', reg.id)), denied);
  await assert.rejects(updateDoc(reg, { status: 'VERIFIED', updatedAt: stamp }), denied);
  await updateDoc(reg, { status: 'CANCELLED', updatedAt: stamp });
  await assert.rejects(setDoc(doc(db, 'public_queues', uid), { patientName: 'Tes' }), denied);
  await assert.rejects(setDoc(doc(db, 'queues', uid), { patientId: uid }), denied);

  await t.test('Transaksi petugas memperbarui papan tanpa membocorkan identitas', async () => {
    const staffId = 'staff-' + uid;
    const staff = client(staffId);
    const guest = client('');
    // Token khusus emulator pada loopback untuk menyiapkan satu akun petugas fiktif.
    const seed = await fetch('http://' + host + '/v1/projects/demo-medicq/databases/(default)/documents/users/' + staffId, {
      method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { role: { stringValue: 'staff' } } }),
    });
    assert.equal(seed.status, 200);
    const Collections = {
      REGISTRATIONS: 'registrations', QUEUES: 'queues', PUBLIC_QUEUES: 'public_queues',
      SERVICES: 'services', QUEUE_COUNTERS: 'queue_counters',
    };
    const imports = {
      'firebase/firestore': require('firebase/firestore'),
      '@/services/firebase': { db: staff, Collections, getTodayString: () => data.visitDate, fromFirestore: value => value },
      '@/services/errorMessages': service('errorMessages'),
      '@/constants/poli-options': service('../constants/poli-options'),
    };
    imports['@/services/queue.repository'] = service('queue.repository', imports);
    const { queueService: queue } = service('queue.service', imports);
    const serviceId = 'poli_umum';
    const visit = doc(staff, 'registrations', 'verified-' + uid);
    await setDoc(visit, { ...data, status: 'VERIFIED' });
    const first = await queue.assignQueue({
      registrationId: visit.id, staffId, serviceId, serviceName: 'Poli Umum', complaints: [], complaintNote: '',
    });
    const raw = doc(staff, 'queues', first.id);
    const board = doc(staff, 'public_queues', first.id);
    const readBoard = async id => (await getDoc(doc(other, 'public_queues', id))).data();
    assert.equal((await getDoc(doc(db, 'queues', first.id))).data().patientId, uid);
    await assert.rejects(getDoc(doc(other, 'queues', first.id)), denied);
    await assert.rejects(getDoc(doc(guest, 'queues', first.id)), denied);
    await assert.rejects(getDoc(doc(guest, 'public_queues', first.id)), denied);
    const safe = await readBoard(first.id);
    assert.deepEqual(safe, {
      serviceId, visitDate: data.visitDate, status: 'WAITING', callCount: 0,
      queueNumber: 'A-001', sequenceNumber: 1, queueOrder: 1,
    });
    await assert.rejects(setDoc(doc(other, 'public_queues', first.id), safe), denied);
    await assert.rejects(updateDoc(board, { patientName: 'Rahasia' }), denied);
    await assert.rejects(updateDoc(board, { patientId: uid }), denied);
    await assert.rejects(updateDoc(board, { status: 'CALLED' }), denied);
    await assert.rejects(updateDoc(raw, { status: 'CALLED' }), denied);
    await assert.rejects(updateDoc(raw, { patientId: 'lain' }), denied);
    const { queueRepository: viewer } = service('queue.repository', {
      ...imports, '@/services/firebase': { ...imports['@/services/firebase'], db: other },
    });
    // Jalankan listener yang sama dengan layar pasien dan TV sepanjang perubahan status.
    const frames = [];
    const stop = viewer.listenPublicByService(serviceId, rows => {
      frames.push(rows.map(row => row.queueNumber + '/' + row.status + '/' + row.callCount));
    }, error => { throw error; });
    t.after(stop);
    await t.waitFor(() => assert.deepEqual(frames.at(-1), ['A-001/WAITING/0']));
    await queue.callQueue(first.id, serviceId);
    await queue.recallQueue(first.id, serviceId);
    assert.equal((await readBoard(first.id)).callCount, 2);
    await t.waitFor(() => assert.deepEqual(frames.at(-1), ['A-001/CALLED/2']));
    const registrationId = queue.newManualVisitId();
    await queue.registerManual({ registrationId, staffId, patientName: 'Uji', serviceId, complaintNote: '' });
    const second = (await getDoc(doc(staff, 'registrations', registrationId))).data().queueId;
    await t.waitFor(() => assert.deepEqual(frames.at(-1), ['A-001/CALLED/2', 'A-002/WAITING/0']));
    await queue.callQueue(second, serviceId);
    await t.waitFor(() => assert.deepEqual(frames.at(-1), ['A-002/CALLED/1']));
    assert.equal((await readBoard(first.id)).status, 'COMPLETED');
    assert.equal((await readBoard(second)).status, 'CALLED');
    await queue.skipQueue(second);
    assert.equal((await readBoard(second)).queueOrder, 3);
    await queue.callQueue(second, serviceId);
    await queue.completeQueue(second, serviceId);
    assert.equal((await readBoard(second)).status, 'COMPLETED');
    await t.waitFor(() => assert.deepEqual(frames.at(-1), []));
  });
});
