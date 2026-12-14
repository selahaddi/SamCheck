package com.samcheck.companion;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Choreographer;
import android.view.Display;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends Activity implements SensorEventListener {

    private static final String TELEMETRY_URL = "http://127.0.0.1:18923/apk-telemetry";
    private static final String TELEMETRY_FILENAME = "samcheck_telemetry.json";
    private static final int REQ_RECORD_AUDIO = 4001;

    private String deviceSerial = "";
    private String micPermissionError = "";

    // Separate executors so audio playback NEVER blocks telemetry delivery!
    private final ExecutorService telemetryPool = Executors.newSingleThreadExecutor();
    private final ExecutorService audioPool = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean syncScheduled = new AtomicBoolean(false);

    private FrameLayout rootContainer;
    private ScrollView dashboardScroll;
    private AmoledTestView amoledView;
    private TouchGridView touchGridView;

    // Hardware Managers
    private SensorManager sensorManager;
    private CameraManager cameraManager;
    private AudioManager audioManager;
    private Vibrator vibrator;

    // Static Display & Hardware Forensics
    private boolean isHdrSupported = false;
    private boolean isWideColorGamut = false;
    private boolean hasJazzhandMultitouch = false;
    private float exactXdpi = 0f;
    private float exactYdpi = 0f;
    private double physicalInches = 0.0;
    private int liveChoreographerHz = 0;

    // 1. AMOLED & Screen Originality
    private int amoledStepsVisited = 0;
    private Boolean amoledVerdict = null; // null = pending, true = pass, false = fail

    // 2. Touch Grid & 10-Finger Multitouch
    private int maxTouchPoints = 0;
    private int touchGridPercent = 0;
    private boolean touchGridCompleted = false;
    private Boolean touchVerdict = null;

    // 3. Proximity, Light & Motion Sensors
    private boolean hasProximity = false;
    private boolean sawProximityNear = false;
    private boolean sawProximityFar = false;
    private boolean proximityPassed = false;
    private float currentProximityCm = -1f;

    private boolean hasLight = false;
    private float minLux = Float.MAX_VALUE;
    private float maxLux = 0f;
    private float currentLux = -1f;
    private boolean lightPassed = false;

    private boolean hasGyro = false;
    private boolean gyroPassed = false;
    private boolean hasAccel = false;
    private boolean accelPassed = false;
    private Boolean sensorsVerdict = null;

    // 4. Earpiece & Loudspeaker
    private boolean earpiecePlayed = false;
    private boolean speakerPlayed = false;
    private Boolean audioVerdict = null;

    // 5. Live Microphone dB
    private boolean micTesting = false;
    private double currentMicDb = 0.0;
    private double maxMicDb = 0.0;
    private boolean micAutoPassed = false;
    private Boolean micVerdict = null;

    // 6. Physical Volume Keys & Vibration
    private boolean volumeUpPressed = false;
    private boolean volumeDownPressed = false;
    private boolean vibrationTriggered = false;
    private Boolean keysVibVerdict = null;

    // 7. Camera, OIS & Torch
    private int cameraModuleCount = 0;
    private boolean hasHardwareOis = false;
    private String rearTorchCameraId = null;
    private boolean torchActive = false;
    private boolean torchTested = false;
    private Boolean cameraTorchVerdict = null;

    // 8. Body, Bottom Chin & Barometer Vacuum Seal
    private boolean hasBarometer = false;
    private float baselineHpa = -1f;
    private float currentHpa = -1f;
    private float maxDeltaHpa = 0f;
    private boolean barometerSealAutoPassed = false;
    private Boolean bodySealVerdict = null;

    // Sync indicator
    private boolean lastHttpSyncOk = false;
    private String lastSyncTimeStr = "";

    // Dashboard Views for Live Updates & Smooth Scrolling
    private TextView tvSyncStatus;
    private TextView tvProgressOverall;

    private LinearLayout card1Amoled, card2Touch, card3Sensors, card4Audio,
            card5Mic, card6KeysVib, card7Camera, card8BodySeal;

    private TextView tvAmoledStatus, tvTouchStatus, tvSensorsStatus, tvAudioStatus,
            tvMicStatus, tvKeysVibStatus, tvCameraStatus, tvBodySealStatus;
    private ProgressBar micProgressBar;

    // Choreographer FPS Measurement
    private int frameCounter = 0;
    private long lastFpsNs = 0L;
    private boolean running = false;

    private final Choreographer.FrameCallback frameCallback = new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long frameTimeNanos) {
            if (!running) return;
            if (lastFpsNs == 0L) lastFpsNs = frameTimeNanos;
            frameCounter++;
            long diff = frameTimeNanos - lastFpsNs;
            if (diff >= 1_000_000_000L) {
                liveChoreographerHz = Math.round((frameCounter * 1_000_000_000f) / diff);
                frameCounter = 0;
                lastFpsNs = frameTimeNanos;
                refreshDashboardLabels();
                scheduleTelemetrySync(false);
            }
            Choreographer.getInstance().postFrameCallback(this);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        cameraManager = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);

        probeStaticHardwareSpecs();

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#0B0F17"));

        dashboardScroll = buildDashboardView();
        amoledView = new AmoledTestView(this);
        touchGridView = new TouchGridView(this);

        rootContainer.addView(dashboardScroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(rootContainer);
        handleLaunchIntent(getIntent());
        scheduleTelemetrySync(true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLaunchIntent(intent);
    }

    private void handleLaunchIntent(Intent intent) {
        if (intent == null) return;
        String extraSerial = intent.getStringExtra("device_serial");
        if (extraSerial != null && !extraSerial.trim().isEmpty()) {
            deviceSerial = extraSerial.trim();
        }
        String tab = intent.getStringExtra("start_tab");
        if ("reset".equalsIgnoreCase(tab)) {
            resetAllTests();
            showDashboardMode(null);
            return;
        }
        if ("amoled".equalsIgnoreCase(tab)) {
            openAmoledMode();
        } else if ("touch".equalsIgnoreCase(tab)) {
            openTouchGridMode();
        } else if ("sensors".equalsIgnoreCase(tab)) {
            showDashboardMode(card3Sensors);
        } else if ("earpiece".equalsIgnoreCase(tab)) {
            showDashboardMode(card4Audio);
            playTestTone(true);
        } else if ("speaker".equalsIgnoreCase(tab)) {
            showDashboardMode(card4Audio);
            playTestTone(false);
        } else if ("mic".equalsIgnoreCase(tab)) {
            showDashboardMode(card5Mic);
            startMicAmplitudeTest();
        } else if ("vibrate".equalsIgnoreCase(tab) || "keys".equalsIgnoreCase(tab)) {
            showDashboardMode(card6KeysVib);
            if ("vibrate".equalsIgnoreCase(tab)) triggerVibrationPulse();
        } else if ("camera".equalsIgnoreCase(tab) || "torch".equalsIgnoreCase(tab)) {
            showDashboardMode(card7Camera);
            if ("torch".equalsIgnoreCase(tab)) setTorch(!torchActive);
        } else if ("barometer".equalsIgnoreCase(tab) || "body".equalsIgnoreCase(tab)) {
            showDashboardMode(card8BodySeal);
            if (hasBarometer) resetBarometerBaseline();
        } else {
            showDashboardMode(null);
        }
    }

    private void resetAllTests() {
        amoledStepsVisited = 0;
        amoledVerdict = null;
        maxTouchPoints = 0;
        touchGridPercent = 0;
        touchGridCompleted = false;
        touchVerdict = null;
        if (touchGridView != null) touchGridView.resetGrid();

        sawProximityNear = false;
        sawProximityFar = false;
        proximityPassed = false;
        minLux = Float.MAX_VALUE;
        maxLux = 0f;
        lightPassed = false;
        gyroPassed = false;
        accelPassed = false;
        sensorsVerdict = null;

        earpiecePlayed = false;
        speakerPlayed = false;
        audioVerdict = null;

        currentMicDb = 0.0;
        maxMicDb = 0.0;
        micAutoPassed = false;
        micVerdict = null;

        volumeUpPressed = false;
        volumeDownPressed = false;
        vibrationTriggered = false;
        keysVibVerdict = null;

        torchTested = false;
        cameraTorchVerdict = null;

        baselineHpa = currentHpa > 0 ? currentHpa : -1f;
        maxDeltaHpa = 0f;
        barometerSealAutoPassed = false;
        bodySealVerdict = null;

        refreshDashboardLabels();
        scheduleTelemetrySync(true);
    }

    private void probeStaticHardwareSpecs() {
        PackageManager pm = getPackageManager();
        hasJazzhandMultitouch = pm.hasSystemFeature(
                PackageManager.FEATURE_TOUCHSCREEN_MULTITOUCH_JAZZHAND);

        Display display = getWindowManager().getDefaultDisplay();
        DisplayMetrics dm = new DisplayMetrics();
        display.getRealMetrics(dm);
        exactXdpi = dm.xdpi;
        exactYdpi = dm.ydpi;
        if (dm.xdpi > 50 && dm.ydpi > 50) {
            double wi = dm.widthPixels / (double) dm.xdpi;
            double hi = dm.heightPixels / (double) dm.ydpi;
            physicalInches = Math.round(Math.hypot(wi, hi) * 100.0) / 100.0;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Display.HdrCapabilities hdr = display.getHdrCapabilities();
            isHdrSupported = hdr != null && hdr.getSupportedHdrTypes() != null
                    && hdr.getSupportedHdrTypes().length > 0;
            isWideColorGamut = display.isWideColorGamut();
        }

        if (sensorManager != null) {
            hasProximity = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY) != null;
            hasLight = sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT) != null;
            hasGyro = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE) != null;
            hasAccel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null;
            hasBarometer = sensorManager.getDefaultSensor(Sensor.TYPE_PRESSURE) != null;
        }

        if (cameraManager != null) {
            try {
                String[] ids = cameraManager.getCameraIdList();
                cameraModuleCount = ids.length;
                for (String id : ids) {
                    CameraCharacteristics cc = cameraManager.getCameraCharacteristics(id);
                    Boolean flash = cc.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    Integer facing = cc.get(CameraCharacteristics.LENS_FACING);
                    if (Boolean.TRUE.equals(flash)
                            && facing != null
                            && facing == CameraCharacteristics.LENS_FACING_BACK
                            && rearTorchCameraId == null) {
                        rearTorchCameraId = id;
                    }
                    int[] oisModes = cc.get(
                            CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION);
                    if (oisModes != null) {
                        for (int m : oisModes) {
                            if (m == CameraCharacteristics.LENS_OPTICAL_STABILIZATION_MODE_ON) {
                                hasHardwareOis = true;
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void enterImmersiveFullscreen(boolean maxBrightness) {
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = maxBrightness ? 1.0f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(lp);

        View decor = getWindow().getDecorView();
        if (maxBrightness) {
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    private void openAmoledMode() {
        rootContainer.removeAllViews();
        amoledView.resetToFirstStep();
        rootContainer.addView(amoledView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        enterImmersiveFullscreen(true);
    }

    private void openTouchGridMode() {
        rootContainer.removeAllViews();
        rootContainer.addView(touchGridView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        enterImmersiveFullscreen(true);
    }

    private void showDashboardMode(final View scrollToCard) {
        enterImmersiveFullscreen(false);
        rootContainer.removeAllViews();
        rootContainer.addView(dashboardScroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        refreshDashboardLabels();
        scheduleTelemetrySync(true);
        if (scrollToCard != null) {
            dashboardScroll.post(() -> dashboardScroll.smoothScrollTo(0, Math.max(0, scrollToCard.getTop() - dp(12))));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        running = true;
        lastFpsNs = 0L;
        frameCounter = 0;
        Choreographer.getInstance().postFrameCallback(frameCallback);
        registerHardwareSensors();
        scheduleTelemetrySync(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        running = false;
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        setTorch(false);
    }

    private void registerHardwareSensors() {
        if (sensorManager == null) return;
        Sensor prox = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        if (prox != null) {
            hasProximity = true;
            sensorManager.registerListener(this, prox, SensorManager.SENSOR_DELAY_UI);
        }
        Sensor light = sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT);
        if (light != null) {
            hasLight = true;
            sensorManager.registerListener(this, light, SensorManager.SENSOR_DELAY_UI);
        }
        Sensor gyro = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        if (gyro != null) {
            hasGyro = true;
            sensorManager.registerListener(this, gyro, SensorManager.SENSOR_DELAY_UI);
        }
        Sensor accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (accel != null) {
            hasAccel = true;
            sensorManager.registerListener(this, accel, SensorManager.SENSOR_DELAY_UI);
        }
        Sensor pressure = sensorManager.getDefaultSensor(Sensor.TYPE_PRESSURE);
        if (pressure != null) {
            hasBarometer = true;
            sensorManager.registerListener(this, pressure, SensorManager.SENSOR_DELAY_GAME);
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        int type = event.sensor.getType();
        boolean importantChange = false;

        if (type == Sensor.TYPE_PROXIMITY) {
            currentProximityCm = event.values[0];
            float maxRange = event.sensor.getMaximumRange();
            if (currentProximityCm < Math.min(2.5f, maxRange * 0.5f)) {
                sawProximityNear = true;
            } else {
                sawProximityFar = true;
            }
            if (sawProximityNear && sawProximityFar && !proximityPassed) {
                proximityPassed = true;
                importantChange = true;
            }
        } else if (type == Sensor.TYPE_LIGHT) {
            currentLux = event.values[0];
            if (currentLux >= 0) {
                if (currentLux < minLux) minLux = currentLux;
                if (currentLux > maxLux) maxLux = currentLux;
                if (!lightPassed && (maxLux - minLux >= 15f || (minLux < 12f && maxLux > 18f))) {
                    lightPassed = true;
                    importantChange = true;
                }
            }
        } else if (type == Sensor.TYPE_GYROSCOPE) {
            float mag = Math.abs(event.values[0]) + Math.abs(event.values[1]) + Math.abs(event.values[2]);
            if (mag > 0.75f && !gyroPassed) {
                gyroPassed = true;
                importantChange = true;
            }
        } else if (type == Sensor.TYPE_ACCELEROMETER) {
            float mag = (float) Math.sqrt(
                    event.values[0] * event.values[0]
                            + event.values[1] * event.values[1]
                            + event.values[2] * event.values[2]);
            if (mag > 8.0f && mag < 11.8f && !accelPassed) {
                accelPassed = true;
                importantChange = true;
            }
        } else if (type == Sensor.TYPE_PRESSURE) {
            currentHpa = event.values[0];
            if (baselineHpa < 0f) {
                baselineHpa = currentHpa;
            } else {
                float delta = Math.abs(currentHpa - baselineHpa);
                if (delta > maxDeltaHpa) maxDeltaHpa = delta;
                if (maxDeltaHpa >= 0.65f && !barometerSealAutoPassed) {
                    barometerSealAutoPassed = true;
                    if (bodySealVerdict == null) bodySealVerdict = true;
                    importantChange = true;
                }
            }
        }

        // Auto-pass sensors verdict: handle both physical proximity models and models without proximity sensor
        boolean proxOk = !hasProximity || proximityPassed;
        boolean secondaryOk = (hasLight && lightPassed) || (hasGyro && gyroPassed) || (!hasLight && !hasGyro && accelPassed);
        if (sensorsVerdict == null && proxOk && secondaryOk) {
            sensorsVerdict = true;
            importantChange = true;
        }

        if (importantChange) {
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    private void resetBarometerBaseline() {
        baselineHpa = currentHpa > 0 ? currentHpa : -1f;
        maxDeltaHpa = 0f;
        refreshDashboardLabels();
        scheduleTelemetrySync(true);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
            volumeUpPressed = true;
            if (volumeDownPressed && vibrationTriggered && keysVibVerdict == null) {
                keysVibVerdict = true;
            }
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            volumeDownPressed = true;
            if (volumeUpPressed && vibrationTriggered && keysVibVerdict == null) {
                keysVibVerdict = true;
            }
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (rootContainer.getChildCount() > 0 && rootContainer.getChildAt(0) != dashboardScroll) {
                showDashboardMode(null);
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    private void triggerVibrationPulse() {
        if (vibrator == null || !vibrator.hasVibrator()) return;
        vibrationTriggered = true;
        if (volumeUpPressed && volumeDownPressed && keysVibVerdict == null) {
            keysVibVerdict = true;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            long[] timings = new long[]{0, 220, 90, 320};
            int[] amps = new int[]{0, 255, 0, 255};
            vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
        } else {
            vibrator.vibrate(450);
        }
        refreshDashboardLabels();
        scheduleTelemetrySync(true);
    }

    private void setTorch(boolean enable) {
        if (cameraManager == null || rearTorchCameraId == null) return;
        try {
            cameraManager.setTorchMode(rearTorchCameraId, enable);
            torchActive = enable;
            if (enable) torchTested = true;
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
        } catch (Exception ignored) {
        }
    }

    private void openCameraApp() {
        try {
            Intent intent = new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA);
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private void openDialerCode(String code) {
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL);
            intent.setData(Uri.parse("tel:" + Uri.encode(code)));
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private void playTestTone(final boolean toEarpiece) {
        audioPool.execute(() -> {
            if (audioManager == null) return;
            int prevMode = audioManager.getMode();
            boolean prevSpeaker = audioManager.isSpeakerphoneOn();
            try {
                int sampleRate = 24000;
                int durationMs = 1200;
                int totalSamples = (sampleRate * durationMs) / 1000;
                short[] pcm = new short[totalSamples];
                for (int i = 0; i < totalSamples; i++) {
                    double freq = (i < totalSamples / 3) ? 523.25
                            : (i < (totalSamples * 2) / 3 ? 659.25 : 783.99);
                    double env = 1.0 - ((i % (totalSamples / 3)) / (double) (totalSamples / 3)) * 0.35;
                    pcm[i] = (short) (Math.sin(2.0 * Math.PI * i * freq / sampleRate) * 26000 * env);
                }

                if (toEarpiece) {
                    audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    audioManager.setSpeakerphoneOn(false);
                    int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
                    audioManager.setStreamVolume(AudioManager.STREAM_VOICE_CALL, Math.max(1, (maxVol * 4) / 5), 0);
                } else {
                    audioManager.setMode(AudioManager.MODE_NORMAL);
                    audioManager.setSpeakerphoneOn(true);
                    int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxVol * 3) / 4), 0);
                }

                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(toEarpiece
                                ? AudioAttributes.USAGE_VOICE_COMMUNICATION
                                : AudioAttributes.USAGE_MEDIA)
                        .setContentType(toEarpiece
                                ? AudioAttributes.CONTENT_TYPE_SPEECH
                                : AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();

                AudioFormat format = new AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build();

                AudioTrack track = new AudioTrack(
                        attrs,
                        format,
                        pcm.length * 2,
                        AudioTrack.MODE_STATIC,
                        AudioManager.AUDIO_SESSION_ID_GENERATE);
                track.write(pcm, 0, pcm.length);
                track.play();
                Thread.sleep(durationMs + 120);
                track.stop();
                track.release();

                if (toEarpiece) earpiecePlayed = true;
                else speakerPlayed = true;
            } catch (Exception ignored) {
            } finally {
                try {
                    audioManager.setSpeakerphoneOn(prevSpeaker);
                    audioManager.setMode(prevMode);
                } catch (Exception ignored) {
                }
                mainHandler.post(() -> {
                    refreshDashboardLabels();
                    scheduleTelemetrySync(true);
                });
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_RECORD_AUDIO) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                micPermissionError = "";
                startMicAmplitudeTest();
            } else {
                micPermissionError = "Mikrofon izni reddedildi — Ayarlardan izin verin.";
                refreshDashboardLabels();
            }
        }
    }

    private void startMicAmplitudeTest() {
        if (micTesting) return;
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            micPermissionError = "Mikrofon izni isteniyor — açılan pencereden 'İzin Ver'e dokunun.";
            refreshDashboardLabels();
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
            return;
        }
        micPermissionError = "";
        micTesting = true;
        currentMicDb = 0.0;
        refreshDashboardLabels();

        new Thread(() -> {
            int sampleRate = 16000;
            int minBuf = AudioRecord.getMinBufferSize(
                    sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minBuf <= 0) minBuf = 4096;
            AudioRecord rec = null;
            try {
                rec = new AudioRecord(
                        MediaRecorder.AudioSource.MIC,
                        sampleRate,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        minBuf * 2);
                short[] buf = new short[minBuf];
                rec.startRecording();
                long end = System.currentTimeMillis() + 3000;
                while (System.currentTimeMillis() < end) {
                    int read = rec.read(buf, 0, buf.length);
                    if (read > 0) {
                        double sumSq = 0;
                        for (int i = 0; i < read; i++) {
                            sumSq += (double) buf[i] * buf[i];
                        }
                        double rms = Math.sqrt(sumSq / read);
                        if (rms > 1) {
                            double db = Math.round(20.0 * Math.log10(rms) * 10.0) / 10.0;
                            currentMicDb = db;
                            if (db > maxMicDb) maxMicDb = db;
                            if (rms > 500) {
                                micAutoPassed = true;
                                if (micVerdict == null) micVerdict = true;
                            }
                        }
                        mainHandler.post(this::refreshDashboardLabels);
                    }
                }
                rec.stop();
            } catch (Exception ignored) {
            } finally {
                if (rec != null) {
                    try {
                        rec.release();
                    } catch (Exception ignored) {
                    }
                }
                micTesting = false;
                mainHandler.post(() -> {
                    refreshDashboardLabels();
                    scheduleTelemetrySync(true);
                });
            }
        }).start();
    }

    private int dp(int val) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, val, getResources().getDisplayMetrics()));
    }

    private GradientDrawable roundedBox(String bgHex, String strokeHex, int radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor(bgHex));
        gd.setCornerRadius(dp(radiusDp));
        if (strokeHex != null) {
            gd.setStroke(dp(1), Color.parseColor(strokeHex));
        }
        return gd;
    }

    private Button styledButton(String text, String bgHex) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setBackground(roundedBox(bgHex, null, 9));
        b.setPadding(dp(10), dp(9), dp(10), dp(9));
        b.setMinimumHeight(dp(40));
        return b;
    }

    private LinearLayout createCard(String title, String guideText) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(roundedBox("#131B2B", "#26334D", 14));
        card.setPadding(dp(14), dp(13), dp(14), dp(13));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(12);
        card.setLayoutParams(lp);

        TextView tvTitle = new TextView(this);
        tvTitle.setText(title);
        tvTitle.setTextColor(Color.parseColor("#38BDF8"));
        tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        tvTitle.setTypeface(Typeface.DEFAULT_BOLD);
        card.addView(tvTitle);

        TextView tvGuide = new TextView(this);
        tvGuide.setText("Ne Yapmalısınız? " + guideText);
        tvGuide.setTextColor(Color.parseColor("#CBD5E1"));
        tvGuide.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.2f);
        tvGuide.setBackground(roundedBox("#0D1422", "#1E293B", 8));
        tvGuide.setPadding(dp(9), dp(7), dp(9), dp(7));
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        glp.topMargin = dp(6);
        glp.bottomMargin = dp(7);
        tvGuide.setLayoutParams(glp);
        card.addView(tvGuide);

        return card;
    }

    private TextView createStatusLine() {
        TextView tv = new TextView(this);
        tv.setTextColor(Color.parseColor("#F1F5F9"));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.8f);
        tv.setLineSpacing(dp(2), 1.05f);
        tv.setPadding(0, dp(2), 0, dp(8));
        return tv;
    }

    private LinearLayout createVerdictButtonsRow(final Runnable onPass, final Runnable onFail) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rlp.topMargin = dp(8);
        row.setLayoutParams(rlp);

        LinearLayout.LayoutParams lp1 = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp1.rightMargin = dp(6);
        Button btnPass = styledButton("Sağlam (PC'ye Gönder) ✅", "#15803D");
        btnPass.setLayoutParams(lp1);
        btnPass.setOnClickListener(v -> {
            onPass.run();
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
        });

        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        Button btnFail = styledButton("Kusurlu / Bozuk ❌", "#B91C1C");
        btnFail.setLayoutParams(lp2);
        btnFail.setOnClickListener(v -> {
            onFail.run();
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
        });

        row.addView(btnPass);
        row.addView(btnFail);
        return row;
    }

    private ScrollView buildDashboardView() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(14), dp(18), dp(14), dp(30));

        // Header
        TextView headerTitle = new TextView(this);
        headerTitle.setText("SamCheck Donanım Ekspertizi (8 Test)");
        headerTitle.setTextColor(Color.WHITE);
        headerTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19f);
        headerTitle.setTypeface(Typeface.DEFAULT_BOLD);
        container.addView(headerTitle);

        tvSyncStatus = new TextView(this);
        tvSyncStatus.setTextColor(Color.parseColor("#4ADE80"));
        tvSyncStatus.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.2f);
        tvSyncStatus.setPadding(0, dp(3), 0, dp(2));
        container.addView(tvSyncStatus);

        tvProgressOverall = new TextView(this);
        tvProgressOverall.setTextColor(Color.parseColor("#94A3B8"));
        tvProgressOverall.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        tvProgressOverall.setPadding(0, 0, 0, dp(12));
        container.addView(tvProgressOverall);

        LinearLayout.LayoutParams halfLeft = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        halfLeft.rightMargin = dp(6);
        LinearLayout.LayoutParams halfRight = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);

        // 1. AMOLED & Screen Originality
        card1Amoled = createCard(
                "1. Ekran Orijinalliği: Saf Siyah & AMOLED Yanık",
                "Testi açın: Ekran çentik dahil %100 parlaklıkla tam ekran olur. Saf Siyah ekranda kenarlardan gri ışık sızıyorsa YAN SANAYİ LCD'dir. Dokunarak Beyaz (saat/klavye yanığı), Koyu Gri (leke) ve RGB renkleri gezip sonucu onaylayın.");
        tvAmoledStatus = createStatusLine();
        card1Amoled.addView(tvAmoledStatus);
        Button btnAmoled = styledButton("Tam Ekran (%100 Parlaklık) Renk Testini Başlat", "#0284C7");
        btnAmoled.setOnClickListener(v -> openAmoledMode());
        card1Amoled.addView(btnAmoled);
        card1Amoled.addView(createVerdictButtonsRow(
                () -> amoledVerdict = true,
                () -> amoledVerdict = false));
        container.addView(card1Amoled);

        // 2. Touch Grid & 10-Finger Multitouch
        card2Touch = createCard(
                "2. 10 Parmak & *#0*# Çerçeve + Çapraz (X) Dokunmatik",
                "Testi açın: Parmağınızla ekranın 4 dış kenarını ve ortadaki X çaprazındaki TÜM kutuları boyayın. Ardından iki elinizle ekrana aynı anda 5–10 parmak koyun (yan sanayi ekranlar genelde 2–5 parmakta tıkanır).");
        tvTouchStatus = createStatusLine();
        card2Touch.addView(tvTouchStatus);
        Button btnTouch = styledButton("Tam Ekran 10 Parmak & X-Izgara Testini Başlat", "#0284C7");
        btnTouch.setOnClickListener(v -> openTouchGridMode());
        card2Touch.addView(btnTouch);
        card2Touch.addView(createVerdictButtonsRow(
                () -> touchVerdict = true,
                () -> touchVerdict = false));
        container.addView(card2Touch);

        // 3. Proximity, Light & Motion Sensors
        card3Sensors = createCard(
                "3. Ekran Altı Yakınlık, Işık ve Hareket Sensörleri",
                "1) Telefonu elinizde dik tutup (kulağa götürür gibi) avucunuzu üst ahizeye 1 sn yaklaştırıp çekin (A/M serisindeki sanal yakınlık sensörü için dik tutmak önemlidir). 2) Işığı elinizle kapatıp açın. 3) Telefonu sağa-sola hafifçe sallayın.");
        tvSensorsStatus = createStatusLine();
        card3Sensors.addView(tvSensorsStatus);
        Button btnStarHash = styledButton("İsterseniz Samsung *#0*# Menüsünü Aç", "#1E293B");
        btnStarHash.setOnClickListener(v -> openDialerCode("*#0*#"));
        card3Sensors.addView(btnStarHash);
        card3Sensors.addView(createVerdictButtonsRow(
                () -> sensorsVerdict = true,
                () -> sensorsVerdict = false));
        container.addView(card3Sensors);

        // 4. Top Earpiece vs Loudspeaker
        card4Audio = createCard(
                "4. Üst Konuşma Ahizesi ve Ana Hoparlör",
                "Önce 'Üst Ahizeyi Çaldır'a basıp kulağınızı telefonun üst ahizesine dayayın; ardından 'Ana Hoparlörü Çaldır'a basıp sesin cızırtısız ve net çıktığını doğrulayıp aşağıdan işaretleyin.");
        tvAudioStatus = createStatusLine();
        card4Audio.addView(tvAudioStatus);
        LinearLayout audioRow = new LinearLayout(this);
        audioRow.setOrientation(LinearLayout.HORIZONTAL);
        Button btnEar = styledButton("Üst Ahizeyi Çaldır", "#0F766E");
        btnEar.setLayoutParams(halfLeft);
        btnEar.setOnClickListener(v -> playTestTone(true));
        Button btnSpk = styledButton("Ana Hoparlörü Çaldır", "#0369A1");
        btnSpk.setLayoutParams(halfRight);
        btnSpk.setOnClickListener(v -> playTestTone(false));
        audioRow.addView(btnEar);
        audioRow.addView(btnSpk);
        card4Audio.addView(audioRow);
        card4Audio.addView(createVerdictButtonsRow(
                () -> audioVerdict = true,
                () -> audioVerdict = false));
        container.addView(card4Audio);

        // 5. Microphone Live dB Test
        card5Mic = createCard(
                "5. Mikrofon Canlı Ses Kayıt (dB) Testi",
                "'Mikrofonu Dinle' butonuna dokunun ve 3 saniye boyunca telefonun alt mikrofonuna konuşun veya hafifçe üfleyin. Ses seviyesi çubuğu yükselince otomatik onaylanır.");
        tvMicStatus = createStatusLine();
        card5Mic.addView(tvMicStatus);
        micProgressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        micProgressBar.setMax(95);
        micProgressBar.setProgress(0);
        LinearLayout.LayoutParams pbLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(12));
        pbLp.bottomMargin = dp(8);
        micProgressBar.setLayoutParams(pbLp);
        card5Mic.addView(micProgressBar);
        Button btnMic = styledButton("Mikrofonu Dinle (3 sn Konuşun / Üfleyin)", "#0284C7");
        btnMic.setOnClickListener(v -> startMicAmplitudeTest());
        card5Mic.addView(btnMic);
        card5Mic.addView(createVerdictButtonsRow(
                () -> micVerdict = true,
                () -> micVerdict = false));
        container.addView(card5Mic);

        // 6. Physical Volume Buttons & Vibration
        card6KeysVib = createCard(
                "6. Fiziksel Yan Tuşlar (Ses + / Ses -) ve Titreşim",
                "1) Telefonun yanındaki Ses Açma (+) ve Ses Kısma (-) tuşlarına birer kez basın (aşağıda yeşil olacak). 2) 'Titreşimi Test Et'e basıp motorun cızırtısız titrediğini hissedin.");
        tvKeysVibStatus = createStatusLine();
        card6KeysVib.addView(tvKeysVibStatus);
        Button btnVib = styledButton("Titreşim Motorunu Çalıştır", "#0284C7");
        btnVib.setOnClickListener(v -> triggerVibrationPulse());
        card6KeysVib.addView(btnVib);
        card6KeysVib.addView(createVerdictButtonsRow(
                () -> keysVibVerdict = true,
                () -> keysVibVerdict = false));
        container.addView(card6KeysVib);

        // 7. Camera, OIS, Torch & *#06# IMEI
        card7Camera = createCard(
                "7. Arka Fener (Flaş), Kameralar (OIS) ve *#06# IMEI",
                "1) 'Feneri Aç/Kapat' ile arka flaşı kontrol edin. 2) 'Kamerayı Aç' ile ön/arka kameralarda netleme ve geniş açı geçişine bakıp geri dönün. 3) '*#06#' ile ekrandaki IMEI'nin kasayla eşleştiğini doğrulayın.");
        tvCameraStatus = createStatusLine();
        card7Camera.addView(tvCameraStatus);
        LinearLayout camRow = new LinearLayout(this);
        camRow.setOrientation(LinearLayout.HORIZONTAL);
        Button btnTorch = styledButton("Fener Aç/Kapat", "#0F766E");
        btnTorch.setLayoutParams(halfLeft);
        btnTorch.setOnClickListener(v -> setTorch(!torchActive));
        Button btnCam = styledButton("Kamerayı Aç", "#0369A1");
        btnCam.setLayoutParams(halfRight);
        btnCam.setOnClickListener(v -> openCameraApp());
        camRow.addView(btnTorch);
        camRow.addView(btnCam);
        card7Camera.addView(camRow);

        Button btnImei = styledButton("*#06# IMEI Ekranını Aç", "#1E293B");
        LinearLayout.LayoutParams topSp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        topSp.topMargin = dp(6);
        btnImei.setLayoutParams(topSp);
        btnImei.setOnClickListener(v -> openDialerCode("*#06#"));
        card7Camera.addView(btnImei);

        card7Camera.addView(createVerdictButtonsRow(
                () -> cameraTorchVerdict = true,
                () -> cameraTorchVerdict = false));
        container.addView(card7Camera);

        // 8. Body, Bottom Chin & Barometer Vacuum Seal
        card8BodySeal = createCard(
                "8. Alt Çerçeve (Çene), Kasa ve Hava Sızdırmazlık (Vakum)",
                hasBarometer
                        ? "1) Ekranın en alt siyah çerçevesinin kalınlığına ve kasa açıklığına bakın. 2) 'Basıncı Sıfırla'ya basıp ekran ve arka kapağı iki parmağınızla hafifçe sıkın (+0.65 hPa artıyorsa su contası sağlamdır!)."
                        : "1) Ekranın en altındaki siyah çene çerçevesi normalden kalın mı (yan sanayi işareti)? 2) Ön kamera merceğinde toz, arka kapakta şişme veya şarj soketinde bolluk var mı bakıp sonucu işaretleyin.");
        tvBodySealStatus = createStatusLine();
        card8BodySeal.addView(tvBodySealStatus);
        if (hasBarometer) {
            Button btnBaro = styledButton("Basıncı Sıfırla ve Kasayı Sıkıştır", "#0284C7");
            btnBaro.setOnClickListener(v -> resetBarometerBaseline());
            card8BodySeal.addView(btnBaro);
        }
        card8BodySeal.addView(createVerdictButtonsRow(
                () -> bodySealVerdict = true,
                () -> bodySealVerdict = false));
        container.addView(card8BodySeal);

        // Reset Button at bottom
        Button btnResetAll = styledButton("Tüm Test Sonuçlarını Sıfırla", "#334155");
        btnResetAll.setOnClickListener(v -> resetAllTests());
        container.addView(btnResetAll);

        scroll.addView(container);
        return scroll;
    }

    private String badge(Boolean v) {
        if (v == null) return "Bekleniyor ⏳";
        return v ? "SAĞLAM ✅ (PC'ye İletildi)" : "KUSURLU ❌ (PC'ye İletildi)";
    }

    private void highlightCard(LinearLayout card, Boolean verdict) {
        if (card == null) return;
        if (Boolean.TRUE.equals(verdict)) {
            card.setBackground(roundedBox("#10241D", "#22C55E", 14));
        } else if (Boolean.FALSE.equals(verdict)) {
            card.setBackground(roundedBox("#281319", "#EF4444", 14));
        } else {
            card.setBackground(roundedBox("#131B2B", "#26334D", 14));
        }
    }

    private void refreshDashboardLabels() {
        if (tvAmoledStatus == null) return;

        int completedCount = 0;
        Boolean[] all = {
                amoledVerdict, touchVerdict, sensorsVerdict, audioVerdict,
                micVerdict, keysVibVerdict, cameraTorchVerdict, bodySealVerdict
        };
        for (Boolean b : all) if (b != null) completedCount++;

        tvSyncStatus.setText(lastHttpSyncOk
                ? "Bilgisayara USB Canlı Geri Bildirim: AKTİF ✅ (" + lastSyncTimeStr + ")"
                : "USB Dosya + Tünel Geri Bildirimi Hazır (" + lastSyncTimeStr + ")");
        tvProgressOverall.setText("Tamamlanan Test: " + completedCount + " / 8  •  Her sonuç anında bilgisayara işlenir");

        tvAmoledStatus.setText(String.format(Locale.US,
                "Sonuç: %s\nEkran: %.2f inç (%.0f×%.0f DPI) • %d Hz • DCI-P3: %s • HDR: %s",
                badge(amoledVerdict), physicalInches, exactXdpi, exactYdpi, liveChoreographerHz,
                isWideColorGamut ? "Var" : "Standart", isHdrSupported ? "Var" : "Yok"));
        highlightCard(card1Amoled, amoledVerdict);

        tvTouchStatus.setText(String.format(Locale.US,
                "Sonuç: %s\nAlgılanan Çoklu Dokunuş: %d Parmak • X-Izgara: %%%d • 5+ Parmak Sürücüsü: %s",
                badge(touchVerdict), maxTouchPoints, touchGridPercent,
                hasJazzhandMultitouch ? "Var ✅" : "Kısıtlı"));
        highlightCard(card2Touch, touchVerdict);

        tvSensorsStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Yakınlık: %s (%.1f cm)  • Işık: %s (%.0f lx)\n• Jiroskop: %s  • İvmeölçer: %s",
                badge(sensorsVerdict),
                !hasProximity ? "Yok" : (proximityPassed ? "SAĞLAM ✅" : "El yaklaştırın"),
                Math.max(0f, currentProximityCm),
                !hasLight ? "Yok" : (lightPassed ? "SAĞLAM ✅" : "Işık değiştirin"),
                Math.max(0f, currentLux),
                !hasGyro ? "Yok" : (gyroPassed ? "SAĞLAM ✅" : "Sallayın"),
                !hasAccel ? "Yok" : (accelPassed ? "SAĞLAM ✅" : "Sallayın")));
        highlightCard(card3Sensors, sensorsVerdict);

        tvAudioStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Üst Ahize: %s  • Ana Hoparlör: %s",
                badge(audioVerdict),
                earpiecePlayed ? "Çalındı ✅" : "Henüz çalınmadı",
                speakerPlayed ? "Çalındı ✅" : "Henüz çalınmadı"));
        highlightCard(card4Audio, audioVerdict);

        tvMicStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Durum: %s • Tepe Seviye: %.1f dB",
                badge(micVerdict),
                !micPermissionError.isEmpty()
                        ? micPermissionError
                        : (micTesting ? "DİNLENİYOR... Şimdi konuşun!" : (micAutoPassed ? "Ses Algılandı ✅" : "Bekleniyor")),
                maxMicDb));
        micProgressBar.setProgress(Math.min(95, (int) Math.round(micTesting ? currentMicDb : maxMicDb)));
        highlightCard(card5Mic, micVerdict);

        tvKeysVibStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• [Ses + %s]   [Ses - %s]   [Titreşim %s]",
                badge(keysVibVerdict),
                volumeUpPressed ? "✅" : "⏳",
                volumeDownPressed ? "✅" : "⏳",
                vibrationTriggered ? "✅" : "⏳"));
        highlightCard(card6KeysVib, keysVibVerdict);

        tvCameraStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Kamera Sayısı: %d • Donanımsal OIS: %s • Fener: %s",
                badge(cameraTorchVerdict),
                cameraModuleCount,
                hasHardwareOis ? "Var ✅" : "Yok/Dijital",
                torchActive ? "AÇIK 🔦" : (torchTested ? "Denendi ✅" : "Kapalı")));
        highlightCard(card7Camera, cameraTorchVerdict);

        if (hasBarometer) {
            tvBodySealStatus.setText(String.format(Locale.US,
                    "Sonuç: %s\n• Barometre: %.2f hPa • Sıkıştırma Farkı: +%.2f hPa %s",
                    badge(bodySealVerdict), currentHpa, maxDeltaHpa,
                    barometerSealAutoPassed ? "(Conta Sağlam ✅)" : "(Kasayı sıkın)"));
        } else {
            tvBodySealStatus.setText(String.format(Locale.US,
                    "Sonuç: %s\n• Bu modelde donanımsal barometre yok; kasa ve alt çerçeveyi gözle onaylayın.",
                    badge(bodySealVerdict)));
        }
        highlightCard(card8BodySeal, bodySealVerdict);
    }

    private JSONObject buildTelemetryJson() {
        JSONObject json = new JSONObject();
        try {
            if (!deviceSerial.isEmpty()) {
                json.put("deviceSerial", deviceSerial);
            }
            json.put("updatedAtMs", System.currentTimeMillis());
            json.put("liveHz", liveChoreographerHz);
            json.put("physicalInches", physicalInches);
            json.put("xdpi", Math.round(exactXdpi));
            json.put("ydpi", Math.round(exactYdpi));
            json.put("isHdrSupported", isHdrSupported);
            json.put("isWideColorGamut", isWideColorGamut);
            json.put("hasJazzhandMultitouch", hasJazzhandMultitouch);

            json.put("completedColorSteps", amoledStepsVisited);
            if (amoledVerdict != null) json.put("amoledPass", amoledVerdict.booleanValue());

            json.put("maxTouchPoints", maxTouchPoints);
            json.put("edgeCoveragePercent", touchGridPercent);
            json.put("touchGridPassed", touchGridCompleted);
            if (touchVerdict != null) json.put("touchPass", touchVerdict.booleanValue());

            json.put("proximityPassed", proximityPassed);
            json.put("lightPassed", lightPassed);
            json.put("currentLux", Math.round(Math.max(0f, currentLux)));
            json.put("gyroPassed", gyroPassed);
            json.put("accelPassed", accelPassed);
            if (sensorsVerdict != null) json.put("sensorsPass", sensorsVerdict.booleanValue());

            json.put("earpiecePlayed", earpiecePlayed);
            json.put("speakerPlayed", speakerPlayed);
            if (audioVerdict != null) json.put("audioPass", audioVerdict.booleanValue());

            json.put("micPassed", micAutoPassed);
            json.put("maxMicDb", maxMicDb);
            if (micVerdict != null) json.put("micVerdict", micVerdict.booleanValue());

            json.put("volumeUpPressed", volumeUpPressed);
            json.put("volumeDownPressed", volumeDownPressed);
            json.put("vibrationTriggered", vibrationTriggered);
            if (keysVibVerdict != null) json.put("keysVibPass", keysVibVerdict.booleanValue());

            json.put("cameraModuleCount", cameraModuleCount);
            json.put("hasHardwareOis", hasHardwareOis);
            json.put("torchTested", torchTested);
            if (cameraTorchVerdict != null) json.put("cameraTorchPass", cameraTorchVerdict.booleanValue());

            json.put("hasBarometer", hasBarometer);
            json.put("currentHpa", Math.round(currentHpa * 100.0) / 100.0);
            json.put("maxDeltaHpa", Math.round(maxDeltaHpa * 100.0) / 100.0);
            json.put("barometerSealPassed", barometerSealAutoPassed);
            if (bodySealVerdict != null) json.put("bodySealPass", bodySealVerdict.booleanValue());
        } catch (Exception ignored) {
        }
        return json;
    }

    /**
     * Dual-channel throttled sync:
     * 1) Always writes JSON to app-external file (readable directly by Electron via `adb shell cat`)
     * 2) Also pushes JSON instantly over `adb reverse` HTTP (127.0.0.1:18923)
     */
    private void scheduleTelemetrySync(boolean immediate) {
        if (!immediate && !syncScheduled.compareAndSet(false, true)) {
            return;
        }
        Runnable task = () -> {
            syncScheduled.set(false);
            final String payloadStr = buildTelemetryJson().toString();
            telemetryPool.execute(() -> {
                // Channel A: Guaranteed local external file (zero permissions required, readable by adb)
                try {
                    File extDir = getExternalFilesDir(null);
                    if (extDir != null) {
                        File tmp = new File(extDir, TELEMETRY_FILENAME + ".tmp");
                        File out = new File(extDir, TELEMETRY_FILENAME);
                        try (FileOutputStream fos = new FileOutputStream(tmp)) {
                            fos.write(payloadStr.getBytes(StandardCharsets.UTF_8));
                            fos.flush();
                        }
                        tmp.renameTo(out);
                    }
                } catch (Exception ignored) {
                }

                // Channel B: Instant USB reverse HTTP push
                boolean httpOk = false;
                HttpURLConnection conn = null;
                try {
                    byte[] payload = payloadStr.getBytes(StandardCharsets.UTF_8);
                    URL url = new URL(TELEMETRY_URL);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(600);
                    conn.setReadTimeout(600);
                    conn.setRequestMethod("POST");
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }
                    int code = conn.getResponseCode();
                    httpOk = (code >= 200 && code < 300);
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }

                final boolean finalOk = httpOk;
                final String nowStr = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
                mainHandler.post(() -> {
                    lastHttpSyncOk = finalOk;
                    lastSyncTimeStr = nowStr;
                    if (tvSyncStatus != null) {
                        tvSyncStatus.setText(finalOk
                                ? "Bilgisayara USB Canlı Geri Bildirim: AKTİF ✅ (" + nowStr + ")"
                                : "USB Dosya Geri Bildirimi Kaydedildi (" + nowStr + ")");
                    }
                });
            });
        };

        if (immediate) {
            mainHandler.post(task);
        } else {
            mainHandler.postDelayed(task, 250);
        }
    }

    /**
     * Fullscreen Cutout-to-Chin 100% Brightness AMOLED / Backlight / Burn-in Inspector
     */
    private class AmoledTestView extends FrameLayout {
        private final String[] colors = {
                "#000000", "#FFFFFF", "#1A1A1A", "#FF0000", "#00FF00", "#0000FF"
        };
        private final String[] titles = {
                "1/6 • SAF SİYAH — Yan Sanayi LCD Arka Işık Kontrolü",
                "2/6 • SAF BEYAZ (%100) — AMOLED Hayalet / Durum Çubuğu Yanığı",
                "3/6 • %10 KOYU GRİ — Kopya OLED Yeşillenme & Revize Toz İzi",
                "4/6 • SAF KIRMIZI — Ölü / Takılı Piksel Kontrolü",
                "5/6 • SAF YEŞİL — Homojenlik Kontrolü",
                "6/6 • SAF MAVİ — Mavi AMOLED Yıpranma Kontrolü"
        };
        private final String[] hints = {
                "Karanlıkta kenarlardan gri ışık sızıyorsa YAN SANAYİ LCD ekrandır! Orijinal AMOLED zifiri siyah kalır. Sonraki renk için boş alana dokunun.",
                "Özellikle en üstteki saat/pil çubuğunda ve klavye yerinde pembe/sarı iz (hayalet ekran) var mı bakın. Sonraki renk için dokunun.",
                "Düşük gride belirgin dalgalanma, leke veya cam altında toz/kabarcık var mı inceleyin.",
                "Siyah kalan veya farklı renkte parlayan piksel var mı bakın.",
                "Ekran genelinde renk tonu eşit mi kontrol edin.",
                "Son renk! İncelemeyi bitirdiyseniz aşağıdan sonucu onaylayıp bilgisayara gönderin."
        };

        private int step = 0;
        private final LinearLayout hudBox;
        private final TextView tvTitle;
        private final TextView tvHint;

        AmoledTestView(Context ctx) {
            super(ctx);
            setBackgroundColor(Color.BLACK);

            hudBox = new LinearLayout(ctx);
            hudBox.setOrientation(LinearLayout.VERTICAL);
            hudBox.setBackground(roundedBox("#D80F172A", "#475569", 14));
            hudBox.setPadding(dp(15), dp(13), dp(15), dp(13));

            FrameLayout.LayoutParams hudLp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            hudLp.gravity = Gravity.BOTTOM;
            hudLp.setMargins(dp(16), dp(16), dp(16), dp(26));

            tvTitle = new TextView(ctx);
            tvTitle.setTextColor(Color.WHITE);
            tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
            tvTitle.setTypeface(Typeface.DEFAULT_BOLD);
            hudBox.addView(tvTitle);

            tvHint = new TextView(ctx);
            tvHint.setTextColor(Color.parseColor("#CBD5E1"));
            tvHint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.4f);
            tvHint.setPadding(0, dp(4), 0, dp(10));
            hudBox.addView(tvHint);

            LinearLayout row = new LinearLayout(ctx);
            row.setOrientation(LinearLayout.HORIZONTAL);
            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            bLp.rightMargin = dp(6);

            Button btnHide = styledButton("Gizle (3sn)", "#334155");
            btnHide.setLayoutParams(bLp);
            btnHide.setOnClickListener(v -> {
                hudBox.setVisibility(View.INVISIBLE);
                mainHandler.postDelayed(() -> hudBox.setVisibility(View.VISIBLE), 3000);
            });

            Button btnPass = styledButton("Sağlam ✅", "#15803D");
            btnPass.setLayoutParams(bLp);
            btnPass.setOnClickListener(v -> {
                amoledVerdict = true;
                scheduleTelemetrySync(true);
                showDashboardMode(card1Amoled);
            });

            LinearLayout.LayoutParams bLpLast = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            Button btnFail = styledButton("Kusurlu ❌", "#B91C1C");
            btnFail.setLayoutParams(bLpLast);
            btnFail.setOnClickListener(v -> {
                amoledVerdict = false;
                scheduleTelemetrySync(true);
                showDashboardMode(card1Amoled);
            });

            row.addView(btnHide);
            row.addView(btnPass);
            row.addView(btnFail);
            hudBox.addView(row);

            addView(hudBox, hudLp);

            setOnClickListener(v -> {
                step = (step + 1) % colors.length;
                amoledStepsVisited = Math.max(amoledStepsVisited, step + 1);
                applyCurrentStep();
                scheduleTelemetrySync(false);
            });
        }

        void resetToFirstStep() {
            step = 0;
            amoledStepsVisited = Math.max(amoledStepsVisited, 1);
            applyCurrentStep();
            scheduleTelemetrySync(true);
        }

        private void applyCurrentStep() {
            setBackgroundColor(Color.parseColor(colors[step]));
            tvTitle.setText(titles[step]);
            tvHint.setText(hints[step]);
        }
    }

    /**
     * Samsung *#0*# Style Perimeter + Diagonal X Touch Grid + Raw 10-Finger Multitouch View
     */
    private class TouchGridView extends View {
        private static final int COLS = 11;
        private static final int ROWS = 21;

        private class Cell {
            int r, c;
            RectF rect = new RectF();
            boolean hit = false;
        }

        private final List<Cell> targetCells = new ArrayList<>();
        private final Paint cellFillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint cellStrokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint pointerPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF passBtnRect = new RectF();
        private final RectF failBtnRect = new RectF();
        private final List<float[]> activePointers = new ArrayList<>();

        TouchGridView(Context ctx) {
            super(ctx);
            cellStrokePaint.setStyle(Paint.Style.STROKE);
            cellStrokePaint.setStrokeWidth(2f);
            cellStrokePaint.setColor(Color.parseColor("#475569"));

            pointerPaint.setStyle(Paint.Style.STROKE);
            pointerPaint.setStrokeWidth(6f);
            pointerPaint.setColor(Color.parseColor("#38BDF8"));

            textPaint.setColor(Color.WHITE);
            textPaint.setTextAlign(Paint.Align.CENTER);
            textPaint.setTypeface(Typeface.DEFAULT_BOLD);
        }

        void resetGrid() {
            for (Cell cell : targetCells) cell.hit = false;
            invalidate();
        }

        @Override
        protected void onSizeChanged(int w, int h, int oldw, int oldh) {
            super.onSizeChanged(w, h, oldw, oldh);
            if (w <= 0 || h <= 0) return;

            boolean[][] keepHits = new boolean[ROWS][COLS];
            for (Cell old : targetCells) keepHits[old.r][old.c] = old.hit;
            targetCells.clear();

            float cw = w / (float) COLS;
            float ch = h / (float) ROWS;

            for (int r = 0; r < ROWS; r++) {
                int diagC1 = Math.round((r * (COLS - 1)) / (float) (ROWS - 1));
                int diagC2 = (COLS - 1) - diagC1;
                for (int c = 0; c < COLS; c++) {
                    boolean isPerimeter = (r == 0 || r == ROWS - 1 || c == 0 || c == COLS - 1);
                    boolean isDiag = (c == diagC1 || c == diagC2);
                    if (isPerimeter || isDiag) {
                        Cell cell = new Cell();
                        cell.r = r;
                        cell.c = c;
                        cell.hit = keepHits[r][c];
                        cell.rect.set(c * cw + 1f, r * ch + 1f, (c + 1) * cw - 1f, (r + 1) * ch - 1f);
                        targetCells.add(cell);
                    }
                }
            }

            // Place Pass/Fail buttons inside the wide empty bottom-center triangle (y = 0.82h..0.89h, x = 0.22w..0.78w)
            // so they NEVER overlap any perimeter or diagonal X cells!
            float btnW = Math.min(dp(106), w * 0.26f);
            float btnH = dp(40);
            float gap = dp(8);
            float yTop = h * 0.82f;
            passBtnRect.set(w / 2f - btnW - gap / 2f, yTop, w / 2f - gap / 2f, yTop + btnH);
            failBtnRect.set(w / 2f + gap / 2f, yTop, w / 2f + btnW + gap / 2f, yTop + btnH);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            canvas.drawColor(Color.parseColor("#070B12"));

            for (Cell cell : targetCells) {
                cellFillPaint.setColor(cell.hit
                        ? Color.parseColor("#9922C55E")
                        : Color.parseColor("#CC1E293B"));
                canvas.drawRect(cell.rect, cellFillPaint);
                canvas.drawRect(cell.rect, cellStrokePaint);
            }

            float cx = getWidth() / 2f;
            float cy = getHeight() * 0.23f;
            textPaint.setTextSize(dp(19));
            textPaint.setColor(touchGridCompleted ? Color.parseColor("#4ADE80") : Color.parseColor("#38BDF8"));
            canvas.drawText(maxTouchPoints + " Parmak  •  %" + touchGridPercent + " Izgara", cx, cy, textPaint);

            textPaint.setTextSize(dp(12));
            textPaint.setColor(Color.parseColor("#E2E8F0"));
            canvas.drawText("1) Dış çerçeve ve X kutularının hepsini boyayın", cx, cy + dp(24), textPaint);
            canvas.drawText("2) İki elinizle aynı anda 5-10 parmak basın", cx, cy + dp(42), textPaint);
            if (touchGridCompleted) {
                textPaint.setColor(Color.parseColor("#4ADE80"));
                canvas.drawText("IZGARA TAMAMLANDI! Bilgisayara gönderildi ✅", cx, cy + dp(64), textPaint);
            }

            // Pass & Fail Buttons
            cellFillPaint.setColor(Color.parseColor("#15803D"));
            canvas.drawRoundRect(passBtnRect, dp(9), dp(9), cellFillPaint);
            textPaint.setTextSize(dp(13));
            textPaint.setColor(Color.WHITE);
            canvas.drawText("Sağlam ✅", passBtnRect.centerX(), passBtnRect.centerY() + dp(5), textPaint);

            cellFillPaint.setColor(Color.parseColor("#B91C1C"));
            canvas.drawRoundRect(failBtnRect, dp(9), dp(9), cellFillPaint);
            canvas.drawText("Kusurlu ❌", failBtnRect.centerX(), failBtnRect.centerY() + dp(5), textPaint);

            for (float[] pt : activePointers) {
                canvas.drawCircle(pt[0], pt[1], dp(28), pointerPaint);
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent event) {
            int action = event.getActionMasked();
            int count = event.getPointerCount();
            if (count > maxTouchPoints) {
                maxTouchPoints = count;
            }

            if (action == MotionEvent.ACTION_DOWN && count == 1) {
                if (passBtnRect.contains(event.getX(), event.getY())) {
                    touchVerdict = true;
                    scheduleTelemetrySync(true);
                    showDashboardMode(card2Touch);
                    return true;
                }
                if (failBtnRect.contains(event.getX(), event.getY())) {
                    touchVerdict = false;
                    scheduleTelemetrySync(true);
                    showDashboardMode(card2Touch);
                    return true;
                }
            }

            activePointers.clear();
            if (action != MotionEvent.ACTION_UP && action != MotionEvent.ACTION_CANCEL) {
                for (int i = 0; i < count; i++) {
                    float x = event.getX(i);
                    float y = event.getY(i);
                    activePointers.add(new float[]{x, y});
                    for (Cell cell : targetCells) {
                        if (!cell.hit && cell.rect.contains(x, y)) {
                            cell.hit = true;
                        }
                    }
                }
            }

            int hitCount = 0;
            for (Cell cell : targetCells) if (cell.hit) hitCount++;
            if (!targetCells.isEmpty()) {
                touchGridPercent = Math.round((hitCount * 100f) / targetCells.size());
                if (touchGridPercent >= 98 && !touchGridCompleted) {
                    touchGridCompleted = true;
                    scheduleTelemetrySync(true);
                }
                // Auto-pass regardless of whether user finished grid first or placed 5+ fingers first!
                if (touchGridCompleted && maxTouchPoints >= 5 && touchVerdict == null) {
                    touchVerdict = true;
                    scheduleTelemetrySync(true);
                }
            }

            invalidate();
            scheduleTelemetrySync(false);
            return true;
        }
    }
}
