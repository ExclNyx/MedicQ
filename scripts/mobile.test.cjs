const assert = require('node:assert/strict');
const { test } = require('node:test');
const service = require('./load-service.cjs');

const { inferMimeType, extractKtpFromRawText } = service('ktp-parser');
const { getFirebaseErrorMessage } = service('errorMessages');

test('KTP sintetis dengan tanggal, NIK, jenis kelamin dan alamat', () => {
  const fields = extractKtpFromRawText('NIK : 0000 0000 0000 0000\nNama : PASIEN UJI\nTempat/Tgl Lahir: KOTA, 9/6/2001\nJenis Kelamin: PEREMPUAN Gol. Darah: O\nAlamat: JL UJI');
  assert.deepEqual(fields, { nik: '0000000000000000', fullName: 'PASIEN UJI', dob: '09-06-2001', gender: 'female', address: 'JL UJI' });
});

test('Hasil OCR yang meragukan tidak mengisi identitas', () => {
  const fields = extractKtpFromRawText('NIK: 123\nTgl Lahir: 31-02-2020\nBerlaku Hingga: 01-01-2030');
  assert.equal(fields.nik, '');
  assert.equal(fields.dob, '');
  assert.equal(fields.gender, null);
  assert.equal(inferMimeType('file:///foto.PNG?test'), 'image/png');
  assert.equal(inferMimeType('content://foto', 'image/jpg'), 'image/jpeg');
  assert.throws(() => inferMimeType('a.txt', 'text/plain'));
});

test('Pesan error tidak meneruskan informasi internal', () => {
  assert.match(getFirebaseErrorMessage({ code: 'firestore/unavailable' }), /jaringan/);
  assert.doesNotMatch(getFirebaseErrorMessage(new Error('internal-data')), /internal-data/);
});

// Simulasi transaksi dengan salinan data. Jika callback gagal, tidak ada tulis parsial.
function queueFixture() {
  const today = '2026-12-19';
  const collections = { SERVICES: 'services', PATIENTS: 'patients', REGISTRATIONS: 'visits', QUEUES: 'queues', PUBLIC_QUEUES: 'public_queues', QUEUE_COUNTERS: 'counter' };
  let data = {
    'visits/r1': { status: 'REGISTRATION_PENDING', visitDate: today, patientId: 'p', patientName: 'Uji' },
    'patients/p': { isVerified: false },
  };
  let id = 0;
  const imports = {
    '@/services/firebase': { Collections: collections, getTodayString: () => today },
    '@/services/errorMessages': service('errorMessages'),
    '@/constants/poli-options': { getServiceById: id => id === 'umum' ? { id, name: 'Poli Umum' } : undefined, getServiceCode: () => 'A' },
    '@/services/queue.repository': { queueRepository: { listActiveByServiceToday: async () => [], getById: async key => ({ ...data['queues/' + key], id: key }) } },
    'firebase/firestore': {
      serverTimestamp: () => 1,
      collection: (_, name) => name,
      doc: (ref, name, key) => name ? { path: name + '/' + key, id: key } : { path: ref + '/' + (++id), id: String(id) },
      runTransaction: async (_, run) => {
        const local = structuredClone(data);
        const result = await run({
          get: async ref => ({ data: () => local[ref.path] }),
          set: (ref, item) => { local[ref.path] = item; },
          update: (ref, item) => {
            if (!local[ref.path]) throw new Error('missing');
            Object.assign(local[ref.path], item);
          },
        });
        data = local;
        return result;
      },
    },
  };
  const input = { registrationId: 'r1', staffId: 'staff', serviceId: 'umum', serviceName: 'Poli Umum', complaints: ['Demam'], complaintNote: '' };
  const { registrationService } = service('registration.service', imports);
  const { queueService } = service('queue.service', imports);
  return {
    queue: queueService,
    verify: (patientId = 'p') => registrationService.verifyPatient('r1', 'staff', patientId),
    assign: overrides => queueService.assignQueue({ ...input, ...overrides }),
    data: () => data,
  };
}

test('Pendaftaran pasien memakai nama profil dan ID yang stabil sampai dibatalkan', async () => {
  const context = { patientName: 'Nama Lengkap', previousVisits: [] };
  const { registrationService } = service('registration.service', {
    '@/services/firebase': { getTodayString: () => '2026-12-19' },
    '@/services/errorMessages': service('errorMessages'),
    '@/services/registration.repository': { registrationRepository: {
      getVisitContext: async () => context,
      create: async (id, item) => {
        assert.equal(item.patientName, 'Nama Lengkap');
        assert.equal(item.status, 'REGISTRATION_PENDING');
        return id;
      },
    } },
  });
  const register = () => registrationService.createRegistration('patient');
  const [first, concurrent] = await Promise.all([register(), register()]);
  assert.equal(first, concurrent);
  context.previousVisits.push({ status: 'CANCELLED' });
  assert.notEqual(await register(), first);
  context.previousVisits.push({ status: 'VERIFIED' }, { status: 'CANCELLED' });
  await assert.rejects(register());
});

test('Pasien loket dan pasien aplikasi memakai urutan poli yang sama tanpa nomor ganda', async () => {
  const f = queueFixture();
  const visit = {
    registrationId: f.queue.newManualVisitId(), patientName: '  Pasien Uji  ', staffId: 'staff',
    serviceId: 'umum', complaintNote: 'Keluhan uji',
  };
  assert.equal(await f.queue.registerManual(visit), 'A-001');
  assert.equal(await f.queue.registerManual(visit), 'A-001');
  const saved = f.data()['visits/' + visit.registrationId];
  assert.equal(saved.patientName, 'Pasien Uji');
  assert.equal(saved.isManual, true);
  assert.equal(saved.status, 'QUEUED');
  const queue = f.data()['queues/' + saved.queueId];
  assert.equal(queue.registrationId, visit.registrationId);
  assert.equal(queue.status, 'WAITING');
  assert.equal(queue.complaintNote, undefined);
  assert.deepEqual(f.data()['public_queues/' + saved.queueId], {
    serviceId: 'umum', queueNumber: 'A-001', visitDate: '2026-12-19',
    sequenceNumber: 1, queueOrder: 1, status: 'WAITING', callCount: 0,
  });
  await assert.rejects(f.queue.registerManual({ ...visit, patientName: 'Orang lain' }));
  await f.verify();
  assert.equal((await f.assign()).queueNumber, 'A-002');
  await f.queue.callQueue(saved.queueId, 'umum');
  await f.queue.completeQueue(saved.queueId, 'umum');
  assert.equal(f.data()['visits/' + visit.registrationId].status, 'COMPLETED');
});

test('Isian loket tidak valid tidak membuat kunjungan atau menghabiskan nomor', async () => {
  const f = queueFixture();
  const input = { registrationId: 'reg', patientName: 'Pasien', staffId: 's', serviceId: 'umum', complaintNote: '' };
  for (const bad of [{ serviceId: 'salah' }, { patientName: '  ' }, { staffId: '' }, { complaintNote: 'x'.repeat(501) }]) {
    await assert.rejects(f.queue.registerManual({ ...input, ...bad }));
  }
  assert.equal(Object.keys(f.data()).length, 2);
});

test('Dua petugas memanggil nomor sama tidak memanggil pasien berikutnya', async () => {
  const f = queueFixture();
  const visit = { patientName: 'Pasien', staffId: 's', serviceId: 'umum', complaintNote: '' };
  await f.queue.registerManual({ ...visit, registrationId: 'first' });
  await f.queue.registerManual({ ...visit, registrationId: 'second' });
  const id = f.data()['visits/first'].queueId;
  await f.queue.callQueue(id, 'umum');
  await assert.rejects(f.queue.callQueue(id, 'umum'));
  assert.equal(f.data()['queues/' + f.data()['visits/second'].queueId].status, 'WAITING');
  assert.equal(f.data()['services/umum'].currentServingQueueId, id);
});

test('Nomor hanya untuk kunjungan terverifikasi hari ini', async () => {
  const f = queueFixture();
  await assert.rejects(f.assign());
  await f.verify();
  assert.equal(f.data()['patients/p'].isVerified, true);
  f.data()['visits/r1'].visitDate = '2026-12-18';
  await assert.rejects(f.assign());
  assert.equal(Object.keys(f.data()).length, 2);
});

test('Pengiriman ulang menjaga nomor, keluhan, poli, dan status kunjungan', async () => {
  const f = queueFixture();
  await f.verify();
  const q = await f.assign();
  assert.equal(q.queueNumber, 'A-001');
  assert.equal((await f.assign({ complaints: [] })).id, q.id);
  await assert.rejects(f.assign({ serviceId: 'gigi' }));
  await assert.rejects(f.verify());
  assert.equal(f.data()['counter/umum_2026-12-19'].lastNumber, 1);
  assert.equal(f.data()['visits/r1'].status, 'QUEUED');
  assert.deepEqual(f.data()['visits/r1'].complaints, ['Demam']);
  assert.deepEqual(Object.keys(f.data()).filter(key => key.startsWith('public_queues/')), ['public_queues/' + q.id]);
  assert.equal(f.data()['public_queues/' + q.id].queueNumber, q.queueNumber);
});

test('Verifikasi ditolak bila identitas di layar berbeda dari pasien pada kunjungan', async () => {
  const f = queueFixture();
  await assert.rejects(f.verify('orang-lain'));
  assert.equal(f.data()['patients/p'].isVerified, false);
  assert.equal(f.data()['visits/r1'].status, 'REGISTRATION_PENDING');
});

test('Profil hilang tidak meninggalkan status terverifikasi', async () => {
  const f = queueFixture();
  delete f.data()['patients/p'];
  await assert.rejects(f.verify(), /missing/);
  assert.equal(f.data()['visits/r1'].status, 'REGISTRATION_PENDING');
});

test('Panggilan ganda, panggil ulang dan selesai memperbarui nomor, poli dan kunjungan', async () => {
  const f = queueFixture();
  await f.verify();
  const q = await f.assign();
  await f.queue.callQueue(q.id, 'umum');
  await assert.rejects(f.queue.callQueue(q.id, 'umum'));
  await f.queue.recallQueue(q.id, 'umum');
  assert.equal(f.data()['queues/' + q.id].callCount, 2);
  assert.equal(f.data()['public_queues/' + q.id].status, 'CALLED');
  await assert.rejects(f.queue.completeQueue(q.id, 'gigi'));
  await f.queue.completeQueue(q.id, 'umum');
  assert.equal(f.data()['queues/' + q.id].status, 'COMPLETED');
  assert.equal(f.data()['public_queues/' + q.id].status, 'COMPLETED');
  assert.equal(f.data()['services/umum'].currentServingQueueId, null);
  assert.equal(f.data()['visits/r1'].status, 'COMPLETED');
  await assert.rejects(f.queue.recallQueue(q.id, 'umum'));
});

test('Panggilan berikutnya menutup kunjungan sebelumnya dan lewati mengantrekan kembali', async () => {
  const f = queueFixture();
  await f.verify();
  const q = await f.assign();
  await f.queue.callQueue(q.id, 'umum');
  f.data()['queues/next'] = { ...q, queueNumber: 'A-002', sequenceNumber: 2, queueOrder: 2, registrationId: null };
  await f.queue.callQueue('next', 'umum');
  assert.equal(f.data()['public_queues/' + q.id].status, 'COMPLETED');
  assert.equal(f.data()['public_queues/next'].status, 'CALLED');
  assert.equal(f.data()['visits/r1'].status, 'COMPLETED');
  await f.queue.skipQueue('next');
  assert.equal(f.data()['queues/next'].status, 'WAITING');
  assert.equal(f.data()['queues/next'].queueOrder, 3);
  assert.equal(f.data()['public_queues/next'].queueOrder, 3);
  assert.equal(f.data()['public_queues/next'].status, 'WAITING');
  assert.equal(f.data()['services/umum'].currentServingQueueId, null);
});

test('Nomor yang dilewati dan pasien baru dengan urutan sama tetap punya posisi berbeda', () => {
  const { queue } = queueFixture();
  const list = [
    { id: 'aktif', sequenceNumber: 2, queueOrder: 2 },
    { id: 'ulang', sequenceNumber: 1, queueOrder: 3 },
    { id: 'baru', sequenceNumber: 3, queueOrder: 3 },
  ];
  assert.equal(queue.getPosition(list, 'baru'), 2);
  assert.equal(queue.getPosition(list, 'ulang'), 1);
  assert.equal(queue.getPosition(list, 'belum-terbit'), null);
});

test('Pencarian pasien melewati halaman kosong dan membatasi hasil', async () => {
  const pages = [];
  const docs = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    data: () => ({ fullName: i >= 47 ? 'Pasien Uji' : 'Nama lain' }),
  }));
  const { patientRepository } = service('patient.repository', {
    '@/services/firebase': { Collections: {}, fromFirestore: raw => raw },
    'firebase/firestore': {
      doc: () => null, collection: () => null, query: (_, ...args) => Object.assign({}, ...args),
      getDoc: async () => ({ exists: () => false }),
      startAfter: last => ({ start: Number(last.id) + 1 }),
      limit: size => ({ size }),
      getDocs: async ({ start = 0, size }) => {
        pages.push([start, size]);
        const batch = docs.slice(start, start + size);
        return { docs: batch, size: batch.length };
      },
    },
  });
  const results = await patientRepository.search('UJI');
  assert.equal(results.length, 30);
  assert.equal(results[0].id, '47');
  assert.deepEqual(pages, [[0, 40], [40, 40]]);
});
