// Hanya untuk Firestore Emulator. Tidak ada kredensial atau akses ke proyek sungguhan.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase/app');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc, serverTimestamp, setLogLevel } = require('firebase/firestore');

test('Aturan akun, profil, pendaftaran, dan antrean pasien', async t => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host ?? '', /^(localhost|127\.0\.0\.1):\d+$/);
  setLogLevel('silent');
  const client = uid => {
    const app = initializeApp({ projectId: 'demo-medicq' }, uid);
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    connectFirestoreEmulator(db, host.split(':')[0], Number(host.split(':')[1]), { mockUserToken: { sub: uid } });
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
});
