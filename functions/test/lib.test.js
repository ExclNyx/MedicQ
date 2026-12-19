const test = require('node:test');
const assert = require('node:assert/strict');
const {
  toPublicQueue, shouldNotifyCalled, buildCalledMessage,
  isExpoPushToken, isDeadTokenTicket, validateImage,
} = require('../lib');

test('toPublicQueue membuang nama, ID pasien, dan registrasi', () => {
  const out = toPublicQueue({
    queueNumber: 'A-001', serviceId: 'poli_umum', status: 'WAITING',
    patientId: 'uid1', patientName: 'Budi', registrationId: 'r1', secret: 'x',
  });
  assert.deepEqual(out, { queueNumber: 'A-001', serviceId: 'poli_umum', status: 'WAITING' });
  assert.ok(!('patientName' in out) && !('patientId' in out) && !('registrationId' in out));
});

test('shouldNotifyCalled: dipanggil pertama kali', () => {
  assert.equal(shouldNotifyCalled({ status: 'WAITING', callCount: 0 }, { status: 'CALLED', callCount: 1 }), true);
});
test('shouldNotifyCalled: panggil ulang (callCount naik)', () => {
  assert.equal(shouldNotifyCalled({ status: 'CALLED', callCount: 1 }, { status: 'CALLED', callCount: 2 }), true);
});
test('shouldNotifyCalled: tidak ada perubahan relevan', () => {
  assert.equal(shouldNotifyCalled({ status: 'CALLED', callCount: 1 }, { status: 'CALLED', callCount: 1 }), false);
  assert.equal(shouldNotifyCalled({ status: 'CALLED', callCount: 1 }, { status: 'COMPLETED', callCount: 1 }), false);
  assert.equal(shouldNotifyCalled(null, { status: 'WAITING' }), false);
  assert.equal(shouldNotifyCalled({ status: 'CALLED' }, null), false);
});

test('buildCalledMessage berisi route yang dikenal aplikasi', () => {
  const m = buildCalledMessage('q1', { queueNumber: 'A-002', serviceName: 'Poli Umum' }, 'ExponentPushToken[abc]');
  assert.equal(m.data.screen, 'queue-status');
  assert.match(m.body, /A-002/);
  assert.equal(m.to, 'ExponentPushToken[abc]');
});

test('isExpoPushToken', () => {
  assert.equal(isExpoPushToken('ExponentPushToken[abc]'), true);
  assert.equal(isExpoPushToken('ExpoPushToken[abc]'), true);
  assert.equal(isExpoPushToken('sembarang'), false);
  assert.equal(isExpoPushToken(undefined), false);
});

test('isDeadTokenTicket', () => {
  assert.equal(isDeadTokenTicket({ status: 'error', details: { error: 'DeviceNotRegistered' } }), true);
  assert.equal(isDeadTokenTicket({ status: 'ok' }), false);
  assert.equal(isDeadTokenTicket(undefined), false);
});

test('validateImage', () => {
  assert.equal(validateImage('data:image/jpeg;base64,AAAA', 100).ok, true);
  assert.equal(validateImage('data:text/html;base64,AAAA', 100).ok, false);
  assert.equal(validateImage('data:image/png;base64,' + 'A'.repeat(200), 100).ok, false);
  assert.equal(validateImage(123, 100).ok, false);
});
