// Logika murni (tanpa Firebase) supaya mudah dites: `npm test`.

/** Hanya field ini yang boleh tampil di public_queues. TIDAK ada nama atau ID pasien. */
const PUBLIC_QUEUE_FIELDS = [
  'queueNumber', 'serviceId', 'serviceName', 'visitDate', 'status',
  'sequenceNumber', 'queueOrder', 'skipCount', 'callCount',
  'createdAt', 'calledAt', 'servedAt', 'completedAt', 'lastSkippedAt',
];

function toPublicQueue(data) {
  const out = {};
  for (const field of PUBLIC_QUEUE_FIELDS) {
    if (data && data[field] !== undefined) out[field] = data[field];
  }
  return out;
}

/** Kirim push hanya saat nomor baru dipanggil atau dipanggil ulang (callCount naik). */
function shouldNotifyCalled(before, after) {
  if (!after || after.status !== 'CALLED') return false;
  if (!before || before.status !== 'CALLED') return true;
  return (after.callCount ?? 0) > (before.callCount ?? 0);
}

function buildCalledMessage(queueId, queue, token) {
  return {
    to: token,
    sound: 'default',
    channelId: 'queue',
    title: 'Giliran Anda!',
    body: `Nomor ${queue.queueNumber} dipanggil. Segera menuju ${queue.serviceName}.`,
    data: { screen: 'queue-status', queueId },
  };
}

function isExpoPushToken(token) {
  return typeof token === 'string' && /^Expo(nent)?PushToken\[.+\]$/.test(token);
}

/** Expo bilang token mati (aplikasi dihapus / logout). Token itu harus dibuang. */
function isDeadTokenTicket(ticket) {
  return Boolean(ticket && ticket.status === 'error' && ticket.details && ticket.details.error === 'DeviceNotRegistered');
}

function validateImage(image, maxChars) {
  if (typeof image !== 'string') return { ok: false, reason: 'Gambar KTP tidak ada.' };
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,/.test(image)) {
    return { ok: false, reason: 'Format gambar harus JPG, PNG, atau WEBP.' };
  }
  if (image.length > maxChars) return { ok: false, reason: 'Gambar terlalu besar. Pakai foto yang lebih kecil.' };
  return { ok: true };
}

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

module.exports = {
  PUBLIC_QUEUE_FIELDS,
  toPublicQueue,
  shouldNotifyCalled,
  buildCalledMessage,
  isExpoPushToken,
  isDeadTokenTicket,
  validateImage,
  dayKey,
};
