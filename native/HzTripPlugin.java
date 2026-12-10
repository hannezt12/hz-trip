package com.hz.hztrip;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import android.util.Base64;
import java.util.Arrays;
import java.util.regex.Pattern;

/** Jembatan antara tampilan web HZ Trip dan TripService (perekam GPS). */
@CapacitorPlugin(
        name = "HzTrip",
        permissions = {
                @Permission(alias = "location", strings = {
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                }),
                @Permission(alias = "notifications", strings = {"android.permission.POST_NOTIFICATIONS"}),
                @Permission(alias = "background", strings = {"android.permission.ACCESS_BACKGROUND_LOCATION"}),
                @Permission(alias = "activity", strings = {"android.permission.ACTIVITY_RECOGNITION"})
        }
)
public class HzTripPlugin extends Plugin {

    private static final Pattern DATE_RE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
    private static final Pattern NAME_RE = Pattern.compile("^[a-z0-9_-]{1,40}$");

    /** Berkas .hzblok yang dibuka dari luar aplikasi, menunggu diambil JS. */
    static String pendBlokName = null, pendBlokB64 = null;
    static HzTripPlugin inst = null;

    /** Dipanggil MainActivity untuk intent VIEW/SEND. Baca isi (maks 30 MB), simpan, beri tahu JS. */
    static void stashBlok(Context ctx, Intent it) {
        try {
            if (it == null) return;
            String act = it.getAction();
            Uri u = null;
            if (Intent.ACTION_VIEW.equals(act)) u = it.getData();
            else if (Intent.ACTION_SEND.equals(act)) u = (Uri) it.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u == null) return;
            String nm = u.getLastPathSegment();
            InputStream in = ctx.getContentResolver().openInputStream(u);
            if (in == null) return;
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n, tot = 0;
            while ((n = in.read(buf)) > 0) {
                tot += n;
                if (tot > 30 * 1024 * 1024) { in.close(); return; }
                bo.write(buf, 0, n);
            }
            in.close();
            pendBlokName = nm == null ? "data" : nm;
            pendBlokB64 = Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
            it.setData(null);
            if (inst != null) inst.notifyListeners("hzblok", new JSObject());
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void takePendingBlok(PluginCall call) {
        JSObject o = new JSObject();
        if (pendBlokB64 != null) {
            o.put("name", pendBlokName);
            o.put("b64", pendBlokB64);
            pendBlokB64 = null;
            pendBlokName = null;
        }
        call.resolve(o);
    }

    @Override
    public void load() {
        inst = this;
        TripService.listener = new TripService.Listener() {
            @Override
            public void onFix(long t, double lat, double lng, float speedMs, float rawMs, float acc, int count) {
                JSObject o = new JSObject();
                o.put("t", t);
                o.put("lat", lat);
                o.put("lng", lng);
                o.put("v", speedMs);
                o.put("vr", rawMs);
                o.put("acc", acc);
                o.put("count", count);
                notifyListeners("fix", o);
            }

            @Override
            public void onState() {
                notifyListeners("state", statusObject());
            }
        };
    }

    @Override
    protected void handleOnDestroy() {
        inst = null;
        TripService.listener = null;
    }

    private boolean hasLocation() {
        return getPermissionState("location") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (hasLocation()) {
            JSObject o = new JSObject();
            o.put("granted", true);
            call.resolve(o);
            return;
        }
        requestPermissionForAliases(new String[]{"location", "notifications"}, call, "permResult");
    }

    @PermissionCallback
    private void permResult(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", hasLocation());
        call.resolve(o);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!hasLocation()) {
            call.reject("Izin lokasi belum diberikan");
            return;
        }
        Context ctx = getContext();
        Intent i = new Intent(ctx, TripService.class).setAction(TripService.ACTION_START);
        try {
            ContextCompat.startForegroundService(ctx, i);
        } catch (Exception e) {
            call.reject("Gagal memulai perekaman: " + e.getMessage());
            return;
        }
        JSObject o = new JSObject();
        o.put("recording", true);
        call.resolve(o);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            getContext().startService(new Intent(getContext(), TripService.class).setAction(TripService.ACTION_STOP));
        } catch (Exception e) {
            call.reject("Gagal mengakhiri: " + e.getMessage());
            return;
        }
        JSObject o = new JSObject();
        o.put("recording", false);
        call.resolve(o);
    }

    private static String modeName() {
        switch (TripService.mode) {
            case TripService.M_SIAGA:
                return "siaga";
            case TripService.M_CEK:
                return "cek";
            case TripService.M_REKAM:
                return "rekam";
            default:
                return "tidur";
        }
    }

    private boolean hasBackground() {
        if (android.os.Build.VERSION.SDK_INT < 29) {
            return hasLocation();
        }
        return getContext().checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    private JSObject statusObject() {
        Context ctx = getContext();
        long now = System.currentTimeMillis();
        JSObject o = new JSObject();
        o.put("mode", modeName());
        o.put("recording", TripService.mode == TripService.M_REKAM);
        o.put("manual", TripService.manual);
        o.put("lastT", TripService.lastT);
        o.put("lastV", TripService.lastSpeed);
        o.put("lastAcc", TripService.lastAcc);
        o.put("count", TripService.count);
        o.put("startedAt", TripService.startedAt);
        o.put("permission", hasLocation());
        o.put("background", hasBackground());
        o.put("actPerm", Trig.actGranted(ctx));
        o.put("notif", Sched.p(ctx).getBoolean("notif", false));
        o.put("overlay", Alert.canPopup(ctx));
        o.put("popupSound", Sched.p(ctx).getString("popupSound", "alarm"));
        o.put("popupName", Sched.p(ctx).getString("popupUriName", ""));
        o.put("auto", Sched.autoPref(ctx));
        if (Sched.expireMasterOff(ctx, now)) {
            Trig.armPlaces(ctx, true);
            Sched.evaluate(ctx);
        }
        o.put("masterOff", Sched.masterOff(ctx));
        o.put("masterOffUntil", Sched.p(ctx).getLong("masterOffUntil", 0L));
        o.put("placeKmh", Sched.placeKmh(ctx));
        o.put("winEnd", Sched.windowEnd(ctx, now));
        o.put("nextStart", Sched.nextStart(ctx, now));
        o.put("paused", now < Sched.pausedUntil(ctx));
        o.put("inPlaces", Sched.p(ctx).getString("inPlaces", ""));
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        o.put("batteryFree", pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        try {
            android.location.LocationManager lm = (android.location.LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            o.put("gpsOn", lm != null && lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER));
            android.hardware.SensorManager sm = (android.hardware.SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
            o.put("sigSensor", sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_SIGNIFICANT_MOTION) != null);
        } catch (Exception ignored) {
        }
        return o;
    }

    /** Pengenal perangkat untuk berkas lokasi: ANDROID_ID dan seri ponsel (Build.MODEL). */
    @PluginMethod
    public void perangkat(PluginCall call) {
        JSObject o = new JSObject();
        String id = "";
        try {
            String v = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID);
            if (v != null) id = v;
        } catch (Exception ignored) {
        }
        o.put("dev", id);
        o.put("seri", android.os.Build.MODEL == null ? "" : android.os.Build.MODEL);
        call.resolve(o);
    }

    private static boolean lokMock(android.location.Location l) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 31) return l.isMock();
            return l.isFromMockProvider();
        } catch (Throwable t) {
            return false;
        }
    }

    /** Satu lokasi GPS (terbaik dalam maks 12 detik) beserta tanda lokasi palsu (mock). */
    @PluginMethod
    public void lokasiSekali(final PluginCall call) {
        final Context ctx = getContext();
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            call.reject("Izin lokasi belum diberikan");
            return;
        }
        final android.location.LocationManager lm = (android.location.LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null || !lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)) {
            call.reject("GPS mati");
            return;
        }
        final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
        final boolean[] done = new boolean[1];
        final boolean[] mock = new boolean[1];
        final android.location.Location[] best = new android.location.Location[1];
        final android.location.LocationListener[] ls = new android.location.LocationListener[1];
        final Runnable[] fin = new Runnable[1];
        fin[0] = new Runnable() {
            public void run() {
                if (done[0]) return;
                done[0] = true;
                try {
                    lm.removeUpdates(ls[0]);
                } catch (Exception ignored) {
                }
                h.removeCallbacksAndMessages(null);
                if (best[0] == null) {
                    call.reject("Lokasi belum didapat");
                    return;
                }
                JSObject o = new JSObject();
                o.put("lat", best[0].getLatitude());
                o.put("lng", best[0].getLongitude());
                o.put("acc", (double) best[0].getAccuracy());
                o.put("mock", mock[0] ? 1 : 0);
                call.resolve(o);
            }
        };
        ls[0] = new android.location.LocationListener() {
            public void onLocationChanged(android.location.Location l) {
                if (lokMock(l)) mock[0] = true;
                if (best[0] == null || l.getAccuracy() < best[0].getAccuracy()) best[0] = l;
                if (l.getAccuracy() <= 15f) fin[0].run();
            }

            public void onStatusChanged(String p, int st, android.os.Bundle b) {
            }

            public void onProviderEnabled(String p) {
            }

            public void onProviderDisabled(String p) {
            }
        };
        try {
            lm.requestLocationUpdates(android.location.LocationManager.GPS_PROVIDER, 500L, 0f, ls[0], android.os.Looper.getMainLooper());
        } catch (Exception e) {
            call.reject("Lokasi tidak bisa dibaca: " + e.getMessage());
            return;
        }
        h.postDelayed(fin[0], 12000L);
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void setSchedule(PluginCall call) {
        Context ctx = getContext();
        try {
            JSArray days = call.getArray("days");
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 7; i++) {
                int in = -1;
                int out = -1;
                if (days != null && i < days.length()) {
                    org.json.JSONObject d = days.getJSONObject(i);
                    in = d.optInt("i", -1);
                    out = d.optInt("o", -1);
                }
                if (i > 0) {
                    sb.append(';');
                }
                if (in < 0 || out <= in) {
                    sb.append("-");
                } else {
                    sb.append(in).append('-').append(out);
                }
            }
            Boolean auto = call.getBoolean("auto", true);
            Integer margin = call.getInt("margin", 30);
            Integer radius = call.getInt("radius", 150);
            Sched.p(ctx).edit()
                    .putString("sched", sb.toString())
                    .putBoolean("auto", auto == null || auto)
                    .putInt("margin", margin == null ? 30 : margin)
                    .putInt("radius", radius == null ? 150 : radius)
                    .putLong("pausedUntil", 0L)
                    .apply();
        } catch (Exception e) {
            call.reject("Jadwal tidak valid: " + e.getMessage());
            return;
        }
        Sched.evaluate(ctx);
        call.resolve(statusObject());
    }

    /** v0.15.1: daftar Tempat (pagar virtual). places = [{lat, lng, r}]; urutannya dipakai JS untuk memetakan nama. */
    @PluginMethod
    public void setPlaces(PluginCall call) {
        Context ctx = getContext();
        try {
            JSArray arr = call.getArray("places");
            StringBuilder sb = new StringBuilder();
            if (arr != null) {
                for (int i = 0; i < arr.length() && i < 90; i++) {
                    org.json.JSONObject d = arr.getJSONObject(i);
                    if (i > 0) {
                        sb.append(';');
                    }
                    sb.append(String.format(java.util.Locale.US, "%.6f,%.6f,%d", d.getDouble("lat"), d.getDouble("lng"), Math.max(100, d.optInt("r", 500))));
                }
            }
            Sched.p(ctx).edit().putString("places", sb.toString()).apply();
        } catch (Exception e) {
            call.reject("Tempat tidak valid: " + e.getMessage());
            return;
        }
        Trig.armPlaces(ctx);
        Sched.evaluate(ctx);
        call.resolve(statusObject());
    }

    // ---- Walking (v0.15.2): perekam jalur blok terpisah, layar boleh mati ----
    @PluginMethod
    public void walkStart(PluginCall call) {
        Context ctx = getContext();
        try {
            WalkService.file(ctx).delete();
            Intent i = new Intent(ctx, WalkService.class).setAction(WalkService.ACTION_START);
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                ctx.startForegroundService(i);
            } else {
                ctx.startService(i);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Walking tidak bisa dimulai: " + e.getMessage());
        }
    }

    @PluginMethod
    public void walkStop(PluginCall call) {
        Context ctx = getContext();
        try {
            ctx.startService(new Intent(ctx, WalkService.class).setAction(WalkService.ACTION_STOP));
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    /** Baca titik Walking mulai dari baris ke-from (0). Hasil: text (baris CSV) dan n (jumlah baris sampai sekarang). */
    @PluginMethod
    public void walkRead(PluginCall call) {
        int from = call.getInt("from", 0);
        StringBuilder sb = new StringBuilder();
        int n = 0;
        try {
            java.io.File f = WalkService.file(getContext());
            if (f.exists()) {
                java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader(f));
                String ln;
                while ((ln = r.readLine()) != null) {
                    if (ln.length() == 0) {
                        continue;
                    }
                    if (n >= from) {
                        sb.append(ln).append('\n');
                    }
                    n++;
                }
                r.close();
            }
        } catch (Exception ignored) {
        }
        JSObject o = new JSObject();
        o.put("text", sb.toString());
        o.put("n", n);
        call.resolve(o);
    }

    /** v0.15.10: off=true matikan total (hentikan layanan, sensor, semua pagar); off=false nyalakan lagi. */
    @PluginMethod
    public void masterOff(PluginCall call) {
        Context ctx = getContext();
        boolean off = Boolean.TRUE.equals(call.getBoolean("off", true));
        try {
            if (off) {
                if (TripService.mode == TripService.M_REKAM && TripService.lastSpeed * 3.6f >= 1f) {
                    call.reject("Berhenti dulu untuk mematikan");
                    return;
                }
                Sched.p(ctx).edit().putBoolean("masterOff", true).putLong("masterOffUntil", Sched.masterOffUntil(ctx, System.currentTimeMillis())).apply();
                if (TripService.instance != null) {
                    ctx.startService(new Intent(ctx, TripService.class).setAction(TripService.ACTION_MASTER_OFF));
                } else {
                    Sched.p(ctx).edit().putBoolean("manual", false).putBoolean("notif", false).apply();
                    Trig.disarmAll(ctx);
                    Sched.arm(ctx);
                }
            } else {
                Sched.p(ctx).edit().putBoolean("masterOff", false).putLong("masterOffUntil", 0L).putLong("pausedUntil", 0L).apply();
                Trig.armPlaces(ctx, true);
                Sched.evaluate(ctx);
            }
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
            return;
        }
        call.resolve(statusObject());
    }

    /** v0.15.11: laju minimum (km/j) untuk langsung merekam di dalam Tempat. */
    @PluginMethod
    public void setPlaceKmh(PluginCall call) {
        Integer v = call.getInt("kmh", 20);
        Sched.p(getContext()).edit().putInt("placeKmh", v == null ? 20 : v).apply();
        call.resolve(statusObject());
    }

    @PluginMethod
    public void resumeAuto(PluginCall call) {
        Context ctx = getContext();
        Sched.p(ctx).edit().putLong("pausedUntil", 0L).apply();
        Sched.evaluate(ctx);
        call.resolve(statusObject());
    }

    @PluginMethod
    public void keepScreen(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        try {
            getActivity().runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    android.view.Window w = getActivity().getWindow();
                    if (on) {
                        w.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        w.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                }
            });
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void setPopupSound(PluginCall call) {
        String m = call.getString("mode", "alarm");
        if (!"alarm".equals(m) && !"notif".equals(m) && !"off".equals(m)) {
            m = "alarm";
        }
        Sched.p(getContext()).edit().putString("popupSound", m).apply();
        call.resolve();
    }

    /** Pilih nada popup lewat pemilih nada bawaan Android (alarm, notifikasi, nada dering). */
    @PluginMethod
    public void pickPopupSound(PluginCall call) {
        try {
            Intent i = new Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER);
            i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE,
                    android.media.RingtoneManager.TYPE_ALARM | android.media.RingtoneManager.TYPE_NOTIFICATION | android.media.RingtoneManager.TYPE_RINGTONE);
            i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
            i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
            i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Nada popup HZ Trip");
            String cur = Sched.p(getContext()).getString("popupUri", "");
            if (cur != null && cur.length() > 0) {
                i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, android.net.Uri.parse(cur));
            }
            startActivityForResult(call, i, "popPicked");
        } catch (Exception e) {
            call.reject("Gagal membuka pemilih nada");
        }
    }

    @ActivityCallback
    private void popPicked(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        JSObject o = new JSObject();
        try {
            if (result.getResultCode() == android.app.Activity.RESULT_OK && result.getData() != null) {
                android.net.Uri u = result.getData().getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
                String name = "";
                if (u != null) {
                    try {
                        android.media.Ringtone r = android.media.RingtoneManager.getRingtone(getContext(), u);
                        name = r != null ? r.getTitle(getContext()) : "";
                    } catch (Throwable ignored) {
                    }
                }
                Sched.p(getContext()).edit().putString("popupUri", u == null ? "" : u.toString()).putString("popupUriName", name).apply();
                o.put("changed", true);
                o.put("name", name);
            } else {
                o.put("changed", false);
            }
        } catch (Throwable t) {
            o.put("changed", false);
        }
        call.resolve(o);
    }

    @PluginMethod
    public void clearPopupSound(PluginCall call) {
        Sched.p(getContext()).edit().remove("popupUri").remove("popupUriName").apply();
        call.resolve();
    }

    @PluginMethod
    public void testPopupSound(PluginCall call) {
        Alert.beep(getContext());
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    android.net.Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void setWatch(PluginCall call) {
        String m = call.getString("mode", "off");
        Intent i = new Intent(getContext(), TripService.class).setAction("notif".equals(m) ? TripService.ACTION_NOTIF : TripService.ACTION_OFF);
        try {
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                getContext().startForegroundService(i);
            } else {
                getContext().startService(i);
            }
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void ensureActivity(PluginCall call) {
        if (Trig.actGranted(getContext())) {
            call.resolve(statusObject());
            return;
        }
        requestPermissionForAlias("activity", call, "actResult");
    }

    @PermissionCallback
    private void actResult(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void ensureBackground(PluginCall call) {
        if (hasBackground() || android.os.Build.VERSION.SDK_INT < 29) {
            call.resolve(statusObject());
            return;
        }
        requestPermissionForAlias("background", call, "bgResult");
    }

    @PermissionCallback
    private void bgResult(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void listDays(PluginCall call) {
        File dir = new File(getContext().getFilesDir(), "points");
        JSArray arr = new JSArray();
        String[] names = dir.list();
        if (names != null) {
            Arrays.sort(names);
            for (String n : names) {
                if (n.startsWith("points-") && n.endsWith(".csv")) {
                    arr.put(n.substring(7, n.length() - 4));
                }
            }
        }
        JSObject o = new JSObject();
        o.put("days", arr);
        call.resolve(o);
    }

    @PluginMethod
    public void readDay(PluginCall call) {
        String date = call.getString("date", "");
        if (!DATE_RE.matcher(date).matches()) {
            call.reject("Tanggal tidak valid");
            return;
        }
        File f = new File(new File(getContext().getFilesDir(), "points"), "points-" + date + ".csv");
        JSObject o = new JSObject();
        o.put("text", f.exists() ? readFile(f) : "");
        call.resolve(o);
    }

    /** Hapus permanen titik GPS dengan waktu dalam [from, to] (ms) pada satu hari. Hanya untuk hari yang sudah lewat. */
    @PluginMethod
    public void deletePoints(PluginCall call) {
        String date = call.getString("date", "");
        long fromT = 0L;
        long toT = 0L;
        try {
            fromT = Long.parseLong(call.getString("from", "0"));
            toT = Long.parseLong(call.getString("to", "0"));
        } catch (NumberFormatException e) {
            call.reject("Parameter tidak valid");
            return;
        }
        final long from = fromT;
        final long to = toT;
        if (!DATE_RE.matcher(date).matches() || to < from) {
            call.reject("Parameter tidak valid");
            return;
        }
        File dir = new File(getContext().getFilesDir(), "points");
        File f = new File(dir, "points-" + date + ".csv");
        JSObject o = new JSObject();
        int removed = 0;
        if (f.exists()) {
            try {
                File tmp = new File(dir, "points-" + date + ".csv.tmp");
                java.io.BufferedReader in = new java.io.BufferedReader(new java.io.InputStreamReader(new java.io.FileInputStream(f), "UTF-8"));
                java.io.BufferedWriter out = new java.io.BufferedWriter(new java.io.OutputStreamWriter(new java.io.FileOutputStream(tmp), "UTF-8"));
                String line;
                while ((line = in.readLine()) != null) {
                    int c = line.indexOf(',');
                    boolean drop = false;
                    if (c > 0) {
                        try {
                            long t = Long.parseLong(line.substring(0, c));
                            drop = t >= from && t <= to;
                        } catch (NumberFormatException ignored) {
                        }
                    }
                    if (drop) {
                        removed++;
                    } else {
                        out.write(line);
                        out.write('\n');
                    }
                }
                in.close();
                out.flush();
                out.close();
                if (!tmp.renameTo(f)) {
                    f.delete();
                    tmp.renameTo(f);
                }
            } catch (Exception e) {
                call.reject("Gagal menghapus titik: " + e.getMessage());
                return;
            }
        }
        o.put("removed", removed);
        call.resolve(o);
    }

    /** Catatan diagnostik pemicu (maks 200 baris terakhir). */
    @PluginMethod
    public void readDiag(PluginCall call) {
        File f = new File(getContext().getFilesDir(), TripService.DIAG_FILE);
        String t = f.exists() ? readFile(f) : "";
        String[] ls = t.split("\n");
        int from = Math.max(0, ls.length - 200);
        StringBuilder sb = new StringBuilder();
        for (int i = from; i < ls.length; i++) {
            if (ls[i].length() > 0) {
                sb.append(ls[i]).append('\n');
            }
        }
        JSObject o = new JSObject();
        o.put("text", sb.toString());
        call.resolve(o);
    }

    @PluginMethod
    public void clearDiag(PluginCall call) {
        new File(getContext().getFilesDir(), TripService.DIAG_FILE).delete();
        call.resolve();
    }

    /** Pulihkan satu hari titik GPS dari cadangan. Ditolak bila berkas hari itu sudah ada dan overwrite bukan "1". */
    @PluginMethod
    public void writeDay(PluginCall call) {
        String date = call.getString("date", "");
        String text = call.getString("text", "");
        boolean over = "1".equals(call.getString("overwrite", "0"));
        if (!DATE_RE.matcher(date).matches()) {
            call.reject("Tanggal tidak valid");
            return;
        }
        try {
            File dir = new File(getContext().getFilesDir(), "points");
            if (!dir.exists()) {
                dir.mkdirs();
            }
            File dest = new File(dir, "points-" + date + ".csv");
            JSObject o = new JSObject();
            if (dest.exists() && !over) {
                o.put("written", false);
                call.resolve(o);
                return;
            }
            File tmp = new File(dir, "points-" + date + ".csv.tmp");
            FileOutputStream out = new FileOutputStream(tmp);
            out.write(text.getBytes("UTF-8"));
            out.flush();
            out.getFD().sync();
            out.close();
            if (!tmp.renameTo(dest)) {
                dest.delete();
                tmp.renameTo(dest);
            }
            o.put("written", true);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Gagal menulis: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveJson(PluginCall call) {
        String name = call.getString("name", "");
        String data = call.getString("data", "");
        if (!NAME_RE.matcher(name).matches()) {
            call.reject("Nama berkas tidak valid");
            return;
        }
        try {
            File dir = new File(getContext().getFilesDir(), "meta");
            if (!dir.exists()) {
                dir.mkdirs();
            }
            File tmp = new File(dir, name + ".json.tmp");
            FileOutputStream out = new FileOutputStream(tmp);
            out.write(data.getBytes("UTF-8"));
            out.flush();
            out.getFD().sync();
            out.close();
            File dest = new File(dir, name + ".json");
            if (!tmp.renameTo(dest)) {
                dest.delete();
                tmp.renameTo(dest);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal menyimpan: " + e.getMessage());
        }
    }

    @PluginMethod
    public void loadJson(PluginCall call) {
        String name = call.getString("name", "");
        if (!NAME_RE.matcher(name).matches()) {
            call.reject("Nama berkas tidak valid");
            return;
        }
        File f = new File(new File(getContext().getFilesDir(), "meta"), name + ".json");
        JSObject o = new JSObject();
        o.put("data", f.exists() ? readFile(f) : "");
        call.resolve(o);
    }

    /** v0.27.66: peringatan batas kecepatan. on = nyala, kmh = batas (angka dasbor). */
    @PluginMethod
    public void setLimit(PluginCall call) {
        Boolean on = call.getBoolean("on", false);
        Integer kmh = call.getInt("kmh", 60);
        Sched.p(getContext()).edit().putBoolean("limOn", on != null && on).putInt("lim", kmh == null ? 60 : Math.max(5, Math.min(200, kmh))).apply();
        if (on != null && on) {
            SpeedAlert.warm(getContext());
        }
        call.resolve();
    }

    /** Coba bunyi tanpa harus berkendara. */
    @PluginMethod
    public void speedAlertTest(PluginCall call) {
        SpeedAlert.warm(getContext());
        SpeedAlert.play(getContext());
        call.resolve();
    }

    /** v0.27.65: tabel kalibrasi kecepatan "g20,g40,g60,g80" (kosong = GPS asli). */
    @PluginMethod
    public void setKal(PluginCall call) {
        String kal = call.getString("kal", "");
        Sched.p(getContext()).edit().putString("kal", kal == null ? "" : kal).apply();
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception e) {
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
            } catch (Exception e2) {
                call.reject("Pengaturan baterai tidak bisa dibuka");
                return;
            }
        }
        call.resolve();
    }

    private static String readFile(File f) {
        try {
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) {
                buf.write(b, 0, n);
            }
            in.close();
            return buf.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
