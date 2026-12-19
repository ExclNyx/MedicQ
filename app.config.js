// Baca app.json, lalu tambah Google Maps key dari env saat build.
// Key TIDAK ditulis di file ini. Isi di .env (lokal) atau EAS env (cloud build).
module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    androidMapsEnabled: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
  },
  android: {
    ...config.android,
    config: {
      ...(config.android && config.android.config),
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY || '' },
    },
  },
});
