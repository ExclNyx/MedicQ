const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const ts = require('typescript');

// Muat logika TypeScript dengan pengganti Firebase lokal, tanpa koneksi atau akun pasien.
function service(name, imports = {}, fetch) {
  const { outputText } = ts.transpileModule(fs.readFileSync('src/services/' + name + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  new Function('exports', 'require', 'fetch', outputText)(result, id => imports[id], fetch);
  return result;
}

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

function rest(fetch) {
  return service('queue.rest', {
    '@/services/firebase': {
      auth: { currentUser: { getIdToken: async () => 'test' } },
      app: { options: { projectId: 'demo-test' } },
      getTodayString: () => '2026-12-19',
    },
    '@/constants/poli-options': {},
  }, fetch);
}

test('Koneksi putus, server gagal, respons tidak valid, lalu muat ulang berhasil', async () => {
  const responses = [
    new Error('network'),
    new Response('internal-data', { status: 503 }),
    new Response('not-json'),
    Response.json([{ document: { name: 'queues/1', fields: {} } }]),
    Response.json([{ readTime: '2026-12-19T00:00:00Z' }]),
  ];
  const { fetchQueues } = rest(async (_, options) => {
    const filters = JSON.parse(options.body).structuredQuery.where.compositeFilter.filters;
    assert.deepEqual(filters.map(f => f.fieldFilter.value.stringValue), ['poli_umum', '2026-12-19']);
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  });
  for (const status of [0, 503, 502, 502]) {
    await assert.rejects(fetchQueues('poli_umum'), err => err.status === status && !err.message.includes('internal-data'));
  }
  assert.deepEqual(await fetchQueues('poli_umum'), []);
});

test('Membatalkan permintaan menghentikan fetch yang masih berjalan', async () => {
  const controller = new AbortController();
  const { fetchQueues } = rest((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    controller.abort();
  }));
  await assert.rejects(fetchQueues('poli_umum', controller.signal), { status: 408 });
});

// Simulasi transaksi dengan salinan data. Jika callback gagal, tidak ada tulis parsial.
function queueFixture() {
  const today = '2026-12-19';
  const collections = { SERVICES: 'services', PATIENTS: 'patients', REGISTRATIONS: 'visits', QUEUES: 'queues', QUEUE_COUNTERS: 'counter' };
  let data = {
    'visits/r1': { status: 'REGISTRATION_PENDING', visitDate: today, patientId: 'p', patientName: 'Uji' },
    'patients/p': { isVerified: false },
  };
  let id = 0;
  const imports = {
    '@/services/firebase': { Collections: collections, getTodayString: () => today },
    '@/services/errorMessages': service('errorMessages'),
    '@/constants/poli-options': { getServiceById: () => undefined, getServiceCode: () => 'A' },
    '@/services/queue.repository': { queueRepository: { listActiveByServiceToday: async () => [], getById: async key => ({ ...data['queues/' + key], id: key }) } },
    'firebase/firestore': {
      serverTimestamp: () => 1,
      collection: (_, name) => name,
      doc: (ref, name, key) => name ? { path: name + '/' + key } : { path: ref + '/' + (++id), id: String(id) },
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
    verify: () => registrationService.verifyPatient('r1', 'staff'),
    assign: overrides => queueService.assignQueue({ ...input, ...overrides }),
    data: () => data,
  };
}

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
  assert.equal(Object.keys(f.data()).length, 4);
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
  await assert.rejects(f.queue.completeQueue(q.id, 'gigi'));
  await f.queue.completeQueue(q.id, 'umum');
  assert.equal(f.data()['queues/' + q.id].status, 'COMPLETED');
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
  assert.equal(f.data()['visits/r1'].status, 'COMPLETED');
  await f.queue.skipQueue('next');
  assert.equal(f.data()['queues/next'].status, 'WAITING');
  assert.equal(f.data()['queues/next'].queueOrder, 3);
  assert.equal(f.data()['services/umum'].currentServingQueueId, null);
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
