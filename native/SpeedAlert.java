package com.hz.hztrip;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;

/**
 * v0.27.66: peringatan batas kecepatan. Nada "ding-dong" (disintesis, tanpa berkas) lalu suara TTS Android
 * ("Anda melebihi batas kecepatan", bila suara Indonesia tidak ada: bahasa Inggris), disertai getar.
 * Tanpa notifikasi dan tanpa popup. Memakai atribut audio panduan navigasi: suara musik dikecilkan sebentar.
 */
final class SpeedAlert {
    private static final int RATE = 22050;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static short[] chime;
    private static TextToSpeech tts;
    private static boolean ttsReady = false;
    private static String ttsText = "Anda melebihi batas kecepatan";
    private static AudioManager.OnAudioFocusChangeListener focusL = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int change) {
        }
    };
    private static long busyUntil = 0L;

    private SpeedAlert() {
    }

    private static AudioAttributes attrs() {
        return new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
    }

    /** Dua nada turun seperti pengumuman bandara; tiap nada: sinus + harmonik kedua, meredup eksponensial. */
    private static short[] makeChime() {
        double[] f = {784.0, 622.25}; // G5 lalu D#5
        double[] dur = {0.55, 0.85};
        int total = 0;
        for (int i = 0; i < f.length; i++) {
            total += (int) (dur[i] * RATE);
        }
        short[] out = new short[total];
        int pos = 0;
        for (int i = 0; i < f.length; i++) {
            int n = (int) (dur[i] * RATE);
            for (int k = 0; k < n; k++) {
                double t = (double) k / RATE;
                double env = Math.exp(-3.4 * t / dur[i] * 1.0) * Math.min(1.0, t / 0.008);
                double s = Math.sin(2 * Math.PI * f[i] * t) + 0.35 * Math.sin(2 * Math.PI * f[i] * 2 * t) + 0.12 * Math.sin(2 * Math.PI * f[i] * 3 * t);
                out[pos + k] = (short) (s * env * 9000);
            }
            pos += n;
        }
        return out;
    }

    private static void ensureTts(final Context app) {
        if (tts != null) {
            return;
        }
        MAIN.post(new Runnable() {
            @Override
            public void run() {
                if (tts != null) {
                    return;
                }
                try {
                    tts = new TextToSpeech(app, new TextToSpeech.OnInitListener() {
                        @Override
                        public void onInit(int status) {
                            if (status != TextToSpeech.SUCCESS || tts == null) {
                                ttsReady = false;
                                return;
                            }
                            try {
                                int r = tts.setLanguage(new Locale("id", "ID"));
                                if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                                    int e = tts.setLanguage(Locale.US);
                                    ttsText = "You are exceeding the speed limit";
                                    ttsReady = e != TextToSpeech.LANG_MISSING_DATA && e != TextToSpeech.LANG_NOT_SUPPORTED;
                                } else {
                                    ttsText = "Anda melebihi batas kecepatan";
                                    ttsReady = true;
                                }
                                tts.setAudioAttributes(attrs());
                            } catch (Throwable t) {
                                ttsReady = false;
                            }
                        }
                    });
                } catch (Throwable t) {
                    tts = null;
                }
            }
        });
    }

    /** Dipanggil saat limit menyala, agar suara TTS siap sebelum pelanggaran pertama. */
    static void warm(Context c) {
        ensureTts(c.getApplicationContext());
    }

    static void play(Context c) {
        final Context app = c.getApplicationContext();
        long now = System.currentTimeMillis();
        if (now < busyUntil) {
            return;
        }
        busyUntil = now + 4500L;
        ensureTts(app);
        vibrate(app);
        final AudioManager am = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
        try {
            if (am != null) {
                if (Build.VERSION.SDK_INT >= 26) {
                    am.requestAudioFocus(new android.media.AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                            .setAudioAttributes(attrs()).setOnAudioFocusChangeListener(focusL).build());
                } else {
                    am.requestAudioFocus(focusL, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
                }
            }
        } catch (Throwable ignored) {
        }
        MAIN.post(new Runnable() {
            @Override
            public void run() {
                playChime();
                MAIN.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        speak(am);
                    }
                }, 1450L);
            }
        });
    }

    private static void playChime() {
        try {
            if (chime == null) {
                chime = makeChime();
            }
            AudioFormat fmt = new AudioFormat.Builder().setSampleRate(RATE)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build();
            final AudioTrack at = new AudioTrack(attrs(), fmt, chime.length * 2, AudioTrack.MODE_STATIC, AudioManager.AUDIO_SESSION_ID_GENERATE);
            at.write(chime, 0, chime.length);
            at.play();
            MAIN.postDelayed(new Runnable() {
                @Override
                public void run() {
                    try {
                        at.release();
                    } catch (Throwable ignored) {
                    }
                }
            }, 1800L);
        } catch (Throwable ignored) {
        }
    }

    private static void speak(final AudioManager am) {
        if (ttsReady && tts != null) {
            try {
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {
                    }

                    @Override
                    public void onDone(String id) {
                        abandon(am);
                    }

                    @Override
                    public void onError(String id) {
                        abandon(am);
                    }
                });
                tts.speak(ttsText, TextToSpeech.QUEUE_FLUSH, null, "hzlim");
                return;
            } catch (Throwable ignored) {
            }
        }
        abandon(am);
    }

    private static void abandon(AudioManager am) {
        try {
            if (am != null) {
                am.abandonAudioFocus(focusL);
            }
        } catch (Throwable ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private static void vibrate(Context c) {
        try {
            Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null) {
                return;
            }
            long[] pat = {0, 220, 110, 220};
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createWaveform(pat, -1));
            } else {
                v.vibrate(pat, -1);
            }
        } catch (Throwable ignored) {
        }
    }
}
