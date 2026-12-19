/**
 * Server MedicQ (Cloud Functions v2).
 *
 *  mirrorPublicQueue  : salin queues -> public_queues TANPA nama/ID pasien.
 *  notifyQueueCalled  : kirim push "Giliran Anda" saat nomor dipanggil (bukan dari HP petugas lagi).
 *  scanKtp            : OCR KTP lewat server. API key OCR hanya ada di server (secret).
 */
const admin = require('firebase-admin');
const { setGlobalOptions } = require('firebase-functions/v2');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');

const {
  REGION, OCR_URL, EXPO_PUSH_URL, OCR_MAX_PER_DAY, OCR_MAX_BASE64_CHARS,
} = require('./config');
const {
  toPublicQueue, shouldNotifyCalled, buildCalledMessage,
  isExpoPushToken, isDeadTokenTicket, validateImage, dayKey,
} = require('./lib');

admin.initializeApp();
const db = admin.firestore();

setGlobalOptions({ region: REGION, maxInstances: 5 });

const OCR_SPACE_API_KEY = defineSecret('OCR_SPACE_API_KEY');

/* ---------------------------------------------------------------- */
/* 1. Salinan antrean yang aman dibaca pasien                        */
/* ---------------------------------------------------------------- */
exports.mirrorPublicQueue = onDocumentWritten('queues/{queueId}', async (event) => {
  const ref = db.collection('public_queues').doc(event.params.queueId);
  const after = event.data && event.data.after;
  if (!after || !after.exists) {
    await ref.delete();
    return;
  }
  await ref.set(toPublicQueue(after.data()));
});

/* ---------------------------------------------------------------- */
/* 2. Push notifikasi dari server                                    */
/* ---------------------------------------------------------------- */
exports.notifyQueueCalled = onDocumentWritten('queues/{queueId}', async (event) => {
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  if (!shouldNotifyCalled(before, after)) return;

  const userSnap = await db.collection('users').doc(after.patientId).get();
  const token = userSnap.exists ? userSnap.get('pushToken') : null;
  if (!isExpoPushToken(token)) return; // pasien belum daftar perangkat: diam saja

  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  // Opsional: nyalakan "Enhanced Push Security" di Expo, lalu isi EXPO_ACCESS_TOKEN di functions/.env
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildCalledMessage(event.params.queueId, after, token)),
  });
  const json = await res.json().catch(() => null);
  const ticket = Array.isArray(json && json.data) ? json.data[0] : json && json.data;

  if (isDeadTokenTicket(ticket)) {
    await userSnap.ref.update({ pushToken: admin.firestore.FieldValue.delete() });
    logger.info('Push token mati dibuang');
  } else if (!res.ok || (ticket && ticket.status === 'error')) {
    logger.warn('Expo Push menolak pesan', { status: res.status });
  }
});

/* ---------------------------------------------------------------- */
/* 3. OCR KTP lewat server                                           */
/* ---------------------------------------------------------------- */
async function consumeOcrQuota(uid) {
  const ref = db.collection('rate_limits').doc(`ocr_${uid}_${dayKey()}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? snap.get('count') || 0 : 0;
    if (used >= OCR_MAX_PER_DAY) {
      throw new HttpsError('resource-exhausted', 'Batas scan KTP hari ini tercapai. Isi data secara manual.');
    }
    tx.set(ref, { count: used + 1, uid, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
  });
}

exports.scanKtp = onCall({ secrets: [OCR_SPACE_API_KEY], timeoutSeconds: 40 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Login dulu sebelum scan KTP.');

  const image = request.data && request.data.image;
  const check = validateImage(image, OCR_MAX_BASE64_CHARS);
  if (!check.ok) throw new HttpsError('invalid-argument', check.reason);

  await consumeOcrQuota(request.auth.uid);

  const form = new FormData();
  form.append('base64Image', image);
  form.append('language', 'eng');
  form.append('isOverlayRequired', 'false');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let res;
  try {
    res = await fetch(OCR_URL, {
      method: 'POST',
      headers: { apikey: OCR_SPACE_API_KEY.value() },
      body: form,
      signal: controller.signal,
    });
  } catch (error) {
    logger.warn('OCR tidak terjangkau', { message: String(error) });
    throw new HttpsError('unavailable', 'Layanan OCR sedang tidak dapat dihubungi. Coba lagi.');
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    logger.warn('OCR gagal', { status: res.status });
    throw new HttpsError('unavailable', `Layanan OCR gagal (HTTP ${res.status}).`);
  }

  // Kirim balik hanya yang dibutuhkan aplikasi.
  return {
    IsErroredOnProcessing: data.IsErroredOnProcessing === true || data.IsErroredOnProcessing === 'true',
    OCRExitCode: data.OCRExitCode,
    ErrorMessage: data.ErrorMessage,
    ErrorDetails: data.ErrorDetails,
    ParsedResults: [{ ParsedText: (data.ParsedResults && data.ParsedResults[0] && data.ParsedResults[0].ParsedText) || '' }],
  };
});
