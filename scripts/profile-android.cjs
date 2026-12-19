// Jalankan saat build MedicQ terbuka di perangkat Android yang terhubung via ADB.
const { execFileSync } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const app = require('../app.json').expo.android.package;

function shell(...args) {
  return execFileSync('adb', ['shell', ...args], { encoding: 'utf8', timeout: 15000 });
}

function number(text, pattern) {
  const match = text.match(pattern);
  return match ? Number(match[1].replaceAll(',', '')) : null;
}

function memory() {
  const info = shell('dumpsys', 'meminfo', app);
  return number(info, /TOTAL PSS:\s*([\d,]+)/) ?? number(info, /^\s*TOTAL\s+([\d,]+)/m);
}

function frames() {
  const info = shell('dumpsys', 'gfxinfo', app);
  return {
    count: number(info, /Total frames rendered:\s*(\d+)/),
    janky: number(info, /Janky frames:\s*(\d+)/),
  };
}

async function measure() {
  const pid = shell('pidof', '-s', app).trim();
  if (!/^\d+$/.test(pid)) throw new Error('Buka aplikasi MedicQ pada HP terlebih dahulu.');
  const before = memory();
  console.log('Gulir dashboard terus-menerus selama 15 detik mulai sekarang.');
  const start = frames();
  const time = performance.now();
  await wait(15000);
  const end = frames();
  const seconds = (performance.now() - time) / 1000;
  const cpuLine = shell('dumpsys', 'cpuinfo').split('\n').find(line => line.includes(pid + '/' + app + ':'));
  const after = memory();
  if (shell('pidof', '-s', app).trim() !== pid) throw new Error('Proses berubah. Ulangi pengukuran.');
  const valid = start.count !== null && end.count !== null && end.count > start.count;
  console.table({
    'FPS rata-rata selama skenario': valid ? ((end.count - start.count) / seconds).toFixed(1) : null,
    'Frame tersendat': valid && start.janky !== null && end.janky !== null ? end.janky - start.janky : null,
    'CPU (%) sampel sistem': cpuLine?.trim().split('%')[0] ?? null,
    'RAM awal (PSS KB)': before,
    'RAM akhir (PSS KB)': after,
  });
  console.log('Nilai null berarti metrik tidak tersedia. FPS termasuk waktu diam. CPU mengikuti jendela sampel Android.');
}

measure().catch(() => {
  console.error('Hubungkan satu HP dengan USB debugging, lalu buka build ' + app + ' dan coba lagi.');
  process.exitCode = 1;
});
