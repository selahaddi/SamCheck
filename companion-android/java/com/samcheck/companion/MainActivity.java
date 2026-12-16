package com.samcheck.companion;

import android.app.Activity;
import android.app.ActivityManager;
import android.bluetooth.BluetoothAdapter;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CameraMetadata;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.OutputConfiguration;
import android.hardware.camera2.params.SessionConfiguration;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.hardware.display.DisplayManager;
import android.hardware.fingerprint.FingerprintManager;
import android.location.GnssStatus;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.Image;
import android.media.ImageReader;
import android.media.MediaDrm;
import android.media.MediaRecorder;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.provider.Settings;
import android.telephony.TelephonyManager;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.opengl.GLES20;
import android.os.BatteryManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.util.Size;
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

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

public class MainActivity extends Activity implements SensorEventListener {

    private static final String TELEMETRY_URL = "http://127.0.0.1:18923/apk-telemetry";
    private static final String TELEMETRY_FILENAME = "samcheck_telemetry.json";
    private static final int REQ_RECORD_AUDIO = 4001;

    private String deviceSerial = "";
    private String sessionToken = "";
    private String micPermissionError = "";

    // Separate executors so audio/stress NEVER block telemetry delivery!
    private final ExecutorService telemetryPool = Executors.newSingleThreadExecutor();
    private final ExecutorService audioPool = Executors.newSingleThreadExecutor();
    private final ExecutorService stressPool = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean syncScheduled = new AtomicBoolean(false);

    private FrameLayout rootContainer;
    private ScrollView dashboardScroll;
    private AmoledTestView amoledView;
    private TouchGridView touchGridView;
    private GhostTouchVerifyView ghostTouchView;

    // Hardware Managers
    private SensorManager sensorManager;
    private CameraManager cameraManager;
    private AudioManager audioManager;
    private Vibrator vibrator;

    // Static Display & Deep Hardware Forensics (v3.0)
    private boolean isHdrSupported = false;
    private boolean isWideColorGamut = false;
    private boolean hasJazzhandMultitouch = false;
    private float exactXdpi = 0f;
    private float exactYdpi = 0f;
    private double physicalInches = 0.0;
    private int liveChoreographerHz = 0;

    private String socModel = "";
    private String gpuRenderer = "";
    private int cpuCores = 0;
    private int cpuMaxMhz = 0;
    private long totalRamMb = 0;
    private long availRamMb = 0;
    private String supportedDisplayModes = "";
    private int maxSupportedModeHz = 0;
    private float hdrMaxNits = 0f;
    private float hdrMinNits = 0f;
    private String cameraDetailsSummary = "";
    private final List<String> cameraIdList = new ArrayList<>();
    private int totalSensorsApk = 0;
    private boolean hasNfc = false;
    private boolean nfcEnabled = false;
    private boolean hasWifi5Ghz = false;
    private boolean hasWifi6Ghz = false;
    private int wifiLinkMbps = 0;
    private int wifiRssiDbm = 0;
    private boolean hasBluetooth = false;
    private boolean hasBle5Phy = false;
    private boolean hasGps = false;
    private String biometricHwStatus = "NONE";

    // v3.5.0 Widevine DRM, User CA Certificates & Wireless Ghost-Touch Verification
    private String widevineLevel = "";
    private String widevineSystemId = "";
    private int userCaCertCount = 0;
    private final List<String> userCaCertSubjects = new ArrayList<>();
    private volatile Boolean wirelessGhostTouchVerified = null;
    private volatile int wirelessGhostTouchEvents = 0;

    // v3.6.0 (Faz 3) Deep Hardware Probes: OLED Current, Physical Cameras + AF, Audio THD/Stereo/Multi-Mic, GNSS/NFC/Compass/Fold/Qi/4K/SIM
    private volatile boolean oledCurrentMeasured = false;
    private volatile int oledBlackCurrentMa = 0;
    private volatile int oledWhiteCurrentMa = 0;
    private volatile int oledDeltaCurrentMa = 0;
    private volatile int choreographerPeakHz = 0;
    private volatile float displayRefreshSettingHz = 0f;

    private volatile int physicalCameraTotalCount = 0;
    private volatile int physicalCameraOpenedCount = 0;
    private volatile int physicalCameraAfSupportedCount = 0;
    private volatile int physicalCameraAfPassedCount = 0;
    private volatile String physicalCameraReport = "";
    private volatile String physicalCameraFailedIds = "";
    private int frontCameraCount = 0;

    private volatile double speakerThdPercent = -1.0;
    private volatile double stereoLeftDb = 0.0;
    private volatile double stereoRightDb = 0.0;
    private volatile double stereoBalanceDiffDb = -1.0;
    private volatile int builtinMicTotalCount = 0;
    private volatile int builtinMicPassedCount = 0;
    private volatile String builtinMicSummary = "";

    private volatile int gnssVisibleSatellites = 0;
    private volatile int gnssUsedSatellites = 0;
    private volatile float gnssMaxCn0DbHz = 0f;
    private volatile float gnssAvgCn0DbHz = 0f;
    private volatile boolean gnssPermissionGranted = false;
    private LocationManager locationManager;
    private GnssStatus.Callback gnssCallback;

    private volatile boolean nfcTagDetected = false;
    private volatile String nfcTagUidHex = "";

    private boolean hasMagnetometer = false;
    private volatile float magneticFieldUt = -1f;
    private volatile boolean magnetometerPassed = false;

    private boolean hasHingeSensor = false;
    private volatile float hingeAngleDeg = -1f;
    private volatile float hingeMinAngleDeg = 999f;
    private volatile float hingeMaxAngleDeg = -1f;
    private int displayCount = 1;

    private volatile boolean wirelessChargingDetected = false;
    private volatile double storageRand4kIops = 0.0;
    private volatile double storageRand4kMbps = 0.0;

    private int simStateCode = 0;
    private boolean simNetworkLocked = false;

    private final BroadcastReceiver batteryReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            int plug = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            if ((plug & BatteryManager.BATTERY_PLUGGED_WIRELESS) != 0 && !wirelessChargingDetected) {
                wirelessChargingDetected = true;
                scheduleTelemetrySync(true);
            }
        }
    };
    private boolean batteryReceiverRegistered = false;

    // v3.0 Automatic Full Stress & Self-Test Diagnostics
    private volatile boolean autoStressRunning = false;
    private volatile int autoStressProgress = 0;
    private volatile String autoStressStage = "";
    private volatile boolean autoStressCompleted = false;
    private volatile long cpuStressScore = 0L;
    private volatile int cpuThrottlePercent = 0;
    private volatile float stressStartTempC = 0f;
    private volatile float stressPeakTempC = 0f;
    private volatile float stressTempDeltaC = 0f;
    private volatile int stressStartVoltMv = 0;
    private volatile int stressMinVoltMv = 0;
    private volatile int stressVoltSagMv = 0;
    private volatile int stressBatteryDropPct = 0;
    /** true = stage 6 ran with the USB cable unplugged (real battery sag), false = while charging */
    private volatile Boolean stressOnBattery = null;
    /** Highest battery discharge current seen under full load (mA, positive number) */
    private volatile int stressPeakDrawMa = 0;
    /** Diagnostics: where the voltage came from and the raw current samples of stage 6 */
    private volatile String stressVoltSource = "";
    private final int[] stressCurrentSamples = new int[20];
    private volatile int stressVoltDistinct = 0;

    // Hardware key attestation (verified on the PC against Google's root certificates)
    private volatile String lastAttestedChallenge = "";
    private volatile JSONArray attestationChain = null;
    private volatile String attestationChallengeHex = "";
    private volatile String attestationError = "";
    private volatile double storageWriteMbps = 0.0;
    private volatile double storageReadMbps = 0.0;
    private Boolean storageIntegrityOk = null;
    private volatile double ramBandwidthMbps = 0.0;
    private Boolean ramIntegrityOk = null;
    private Boolean acousticLoopbackPassed = null;
    // Automatic earpiece / top-microphone / torch checks and the guided (self-detecting) stage
    private volatile Boolean earpieceAutoPassed = null;
    private volatile double earpieceToneSnrDb = 0.0;
    private volatile Boolean topMicAutoPassed = null;
    private volatile double topMicToneSnrDb = 0.0;
    private volatile Boolean torchAutoVerified = null;
    private volatile boolean guidedStageDone = false;
    private volatile double acousticToneSnrDb = 0.0;
    private Boolean vibrationAutoVerified = null;
    private volatile float vibrationAccelPeak = 0f;
    private Boolean cameraLiveOpenPassed = null;
    private volatile int cameraLiveOpenedCount = 0;
    private String cameraLiveError = "";

    private volatile boolean captureStressAccel = false;
    private volatile float stressAccelMin = Float.MAX_VALUE;
    private volatile float stressAccelMax = 0f;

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
    private volatile boolean proximityPassed = false;
    private float currentProximityCm = -1f;

    private boolean hasLight = false;
    private float minLux = Float.MAX_VALUE;
    private float maxLux = 0f;
    private float currentLux = -1f;
    private volatile boolean lightPassed = false;

    private boolean hasGyro = false;
    private volatile boolean gyroPassed = false;
    private boolean hasAccel = false;
    private volatile boolean accelPassed = false;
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
    private volatile boolean volumeUpPressed = false;
    private volatile boolean volumeDownPressed = false;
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
    private volatile boolean barometerSealAutoPassed = false;
    private Boolean bodySealVerdict = null;

    // Sync indicator
    private boolean lastHttpSyncOk = false;
    private String lastSyncTimeStr = "";

    // Dashboard Views for Live Updates & Smooth Scrolling
    private TextView tvSyncStatus;
    private TextView tvProgressOverall;

    private LinearLayout card0Stress, card1Amoled, card2Touch, card3Sensors, card4Audio,
            card5Mic, card6KeysVib, card7Camera, card8BodySeal;

    // Cards the phone verified by itself are folded away (same rule as the desktop checklist)
    private LinearLayout cardAutoSummary;
    private TextView tvAutoSummary;
    private Button btnToggleAutoCards;
    private boolean showAutoCards = false;

    private TextView tvStressStatus, tvAmoledStatus, tvTouchStatus, tvSensorsStatus, tvAudioStatus,
            tvMicStatus, tvKeysVibStatus, tvCameraStatus, tvBodySealStatus;
    private ProgressBar stressProgressBar, micProgressBar;

    // Choreographer FPS Measurement (samples for 3 seconds on resume, then stops to avoid 120 FPS redraw lag!)
    private int frameCounter = 0;
    private long lastFpsNs = 0L;
    private long fpsMeasureUntilMs = 0L;
    private boolean running = false;

    private final Choreographer.FrameCallback frameCallback = new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long frameTimeNanos) {
            if (!running) return;
            if (lastFpsNs == 0L) lastFpsNs = frameTimeNanos;
            frameCounter++;
            long diff = frameTimeNanos - lastFpsNs;
            if (diff >= 1_000_000_000L) {
                int measured = Math.round((frameCounter * 1_000_000_000f) / diff);
                boolean changed = (measured != liveChoreographerHz);
                liveChoreographerHz = measured;
                if (liveChoreographerHz > choreographerPeakHz) {
                    choreographerPeakHz = liveChoreographerHz;
                }
                frameCounter = 0;
                lastFpsNs = frameTimeNanos;
                if (changed) {
                    refreshDashboardLabels();
                    scheduleTelemetrySync(false);
                }
            }
            if (System.currentTimeMillis() < fpsMeasureUntilMs) {
                Choreographer.getInstance().postFrameCallback(this);
            }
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
        ghostTouchView = new GhostTouchVerifyView(this);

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
        String extraToken = intent.getStringExtra("session_token");
        if (extraToken != null && !extraToken.trim().isEmpty()) {
            sessionToken = extraToken.trim();
        }
        String extraChallenge = intent.getStringExtra("attest_challenge");
        if (extraChallenge != null && extraChallenge.matches("[0-9a-fA-F]{16,128}")
                && !extraChallenge.equalsIgnoreCase(lastAttestedChallenge)) {
            lastAttestedChallenge = extraChallenge;
            final String ch = extraChallenge;
            new Thread(() -> runKeyAttestation(ch), "SamCheckAttest").start();
        }
        String tab = intent.getStringExtra("start_tab");
        if ("reset".equalsIgnoreCase(tab)) {
            resetAllTests();
            showDashboardMode(null);
            return;
        }
        if ("stress".equalsIgnoreCase(tab) || "auto_stress".equalsIgnoreCase(tab)) {
            showDashboardMode(card0Stress);
            runAutoFullStressSuite();
        } else if ("amoled".equalsIgnoreCase(tab)) {
            openAmoledMode();
        } else if ("touch".equalsIgnoreCase(tab)) {
            openTouchGridMode();
        } else if ("ghost_touch".equalsIgnoreCase(tab)) {
            openGhostTouchVerifyMode();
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

        autoStressRunning = false;
        autoStressProgress = 0;
        autoStressStage = "";
        autoStressCompleted = false;
        cpuStressScore = 0L;
        cpuThrottlePercent = 0;
        stressStartTempC = 0f;
        stressPeakTempC = 0f;
        stressTempDeltaC = 0f;
        stressStartVoltMv = 0;
        stressMinVoltMv = 0;
        stressVoltSagMv = 0;
        stressBatteryDropPct = 0;
        stressOnBattery = null;
        stressPeakDrawMa = 0;
        storageWriteMbps = 0.0;
        storageReadMbps = 0.0;
        storageIntegrityOk = null;
        ramBandwidthMbps = 0.0;
        ramIntegrityOk = null;
        acousticLoopbackPassed = null;
        acousticToneSnrDb = 0.0;
        earpieceAutoPassed = null;
        earpieceToneSnrDb = 0.0;
        topMicAutoPassed = null;
        topMicToneSnrDb = 0.0;
        torchAutoVerified = null;
        guidedStageDone = false;
        vibrationAutoVerified = null;
        vibrationAccelPeak = 0f;
        cameraLiveOpenPassed = null;
        cameraLiveOpenedCount = 0;
        cameraLiveError = "";
        wirelessGhostTouchVerified = null;
        wirelessGhostTouchEvents = 0;
        oledCurrentMeasured = false;
        oledBlackCurrentMa = 0;
        oledWhiteCurrentMa = 0;
        oledDeltaCurrentMa = 0;
        physicalCameraTotalCount = 0;
        physicalCameraOpenedCount = 0;
        physicalCameraAfSupportedCount = 0;
        physicalCameraAfPassedCount = 0;
        physicalCameraReport = "";
        physicalCameraFailedIds = "";
        speakerThdPercent = -1.0;
        stereoLeftDb = 0.0;
        stereoRightDb = 0.0;
        stereoBalanceDiffDb = -1.0;
        builtinMicTotalCount = 0;
        builtinMicPassedCount = 0;
        builtinMicSummary = "";
        storageRand4kIops = 0.0;
        storageRand4kMbps = 0.0;

        refreshDashboardLabels();
        scheduleTelemetrySync(true);
    }

    private String probeGpuRendererEgl() {
        EGLDisplay eglDisplay = EGL14.EGL_NO_DISPLAY;
        EGLContext eglContext = EGL14.EGL_NO_CONTEXT;
        EGLSurface eglSurface = EGL14.EGL_NO_SURFACE;
        try {
            eglDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
            if (eglDisplay == EGL14.EGL_NO_DISPLAY) return "";
            int[] version = new int[2];
            if (!EGL14.eglInitialize(eglDisplay, version, 0, version, 1)) return "";
            int[] configAttr = {
                    EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
                    EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
                    EGL14.EGL_RED_SIZE, 8,
                    EGL14.EGL_GREEN_SIZE, 8,
                    EGL14.EGL_BLUE_SIZE, 8,
                    EGL14.EGL_NONE
            };
            EGLConfig[] configs = new EGLConfig[1];
            int[] numConfigs = new int[1];
            if (!EGL14.eglChooseConfig(eglDisplay, configAttr, 0, configs, 0, 1, numConfigs, 0) || numConfigs[0] <= 0) {
                return "";
            }
            int[] ctxAttr = {EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE};
            eglContext = EGL14.eglCreateContext(eglDisplay, configs[0], EGL14.EGL_NO_CONTEXT, ctxAttr, 0);
            int[] surfAttr = {EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE};
            eglSurface = EGL14.eglCreatePbufferSurface(eglDisplay, configs[0], surfAttr, 0);
            if (eglContext == null || eglSurface == null || eglContext == EGL14.EGL_NO_CONTEXT || eglSurface == EGL14.EGL_NO_SURFACE) {
                return "";
            }
            if (!EGL14.eglMakeCurrent(eglDisplay, eglSurface, eglSurface, eglContext)) {
                return "";
            }
            String renderer = GLES20.glGetString(GLES20.GL_RENDERER);
            return renderer != null ? renderer.trim() : "";
        } catch (Throwable ignored) {
            return "";
        } finally {
            try {
                if (eglDisplay != EGL14.EGL_NO_DISPLAY) {
                    EGL14.eglMakeCurrent(eglDisplay, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
                    if (eglSurface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(eglDisplay, eglSurface);
                    if (eglContext != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(eglDisplay, eglContext);
                    EGL14.eglTerminate(eglDisplay);
                }
            } catch (Throwable ignored) {
            }
        }
    }

    private void probeStaticHardwareSpecs() {
        PackageManager pm = getPackageManager();
        hasJazzhandMultitouch = pm.hasSystemFeature(
                PackageManager.FEATURE_TOUCHSCREEN_MULTITOUCH_JAZZHAND);
        hasGps = pm.hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS);

        cpuCores = Runtime.getRuntime().availableProcessors();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            String sm = Build.SOC_MODEL;
            socModel = (sm != null && !sm.trim().isEmpty() && !Build.UNKNOWN.equals(sm))
                    ? sm.trim()
                    : (Build.HARDWARE + " / " + Build.BOARD);
        } else {
            socModel = Build.HARDWARE + " / " + Build.BOARD;
        }

        int maxKhz = 0;
        for (int i = 0; i < Math.max(8, cpuCores); i++) {
            File f = new File("/sys/devices/system/cpu/cpu" + i + "/cpufreq/cpuinfo_max_freq");
            if (f.exists()) {
                try (BufferedReader br = new BufferedReader(new FileReader(f))) {
                    String line = br.readLine();
                    if (line != null) {
                        int k = Integer.parseInt(line.trim());
                        if (k > maxKhz) maxKhz = k;
                    }
                } catch (Exception ignored) {
                }
            }
        }
        cpuMaxMhz = maxKhz > 0 ? Math.round(maxKhz / 1000f) : 0;

        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                totalRamMb = Math.round(mi.totalMem / (1024.0 * 1024.0));
                availRamMb = Math.round(mi.availMem / (1024.0 * 1024.0));
            }
        } catch (Exception ignored) {
        }

        gpuRenderer = probeGpuRendererEgl();
        probeWidevineDrm();
        probeUserCaCerts();
        probeDisplayRefreshAndMultiDisplay();
        probeSimNetworkLock();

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

        try {
            Display.Mode[] modes = display.getSupportedModes();
            if (modes != null && modes.length > 0) {
                StringBuilder sb = new StringBuilder();
                int topHz = 0;
                for (Display.Mode m : modes) {
                    int hz = Math.round(m.getRefreshRate());
                    if (hz > topHz) topHz = hz;
                    String token = m.getPhysicalWidth() + "x" + m.getPhysicalHeight() + "@" + hz + "Hz";
                    if (sb.indexOf(token) < 0) {
                        if (sb.length() > 0) sb.append(", ");
                        sb.append(token);
                    }
                }
                supportedDisplayModes = sb.toString();
                maxSupportedModeHz = topHz;
            }
        } catch (Exception ignored) {
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Display.HdrCapabilities hdr = display.getHdrCapabilities();
            isHdrSupported = hdr != null && hdr.getSupportedHdrTypes() != null
                    && hdr.getSupportedHdrTypes().length > 0;
            if (hdr != null) {
                hdrMaxNits = Math.max(0f, hdr.getDesiredMaxLuminance());
                hdrMinNits = Math.max(0f, hdr.getDesiredMinLuminance());
            }
            isWideColorGamut = display.isWideColorGamut();
        }

        if (sensorManager != null) {
            hasProximity = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY) != null;
            hasLight = sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT) != null;
            hasGyro = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE) != null;
            hasAccel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null;
            hasBarometer = sensorManager.getDefaultSensor(Sensor.TYPE_PRESSURE) != null;
            try {
                totalSensorsApk = sensorManager.getSensorList(Sensor.TYPE_ALL).size();
            } catch (Exception ignored) {
            }
        }

        try {
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(this);
            if (nfc != null) {
                hasNfc = true;
                nfcEnabled = nfc.isEnabled();
            } else {
                hasNfc = pm.hasSystemFeature(PackageManager.FEATURE_NFC);
            }
        } catch (Exception ignored) {
        }

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                hasWifi5Ghz = wm.is5GHzBandSupported();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    hasWifi6Ghz = wm.is6GHzBandSupported();
                }
                WifiInfo wi = wm.getConnectionInfo();
                if (wi != null) {
                    wifiLinkMbps = Math.max(0, wi.getLinkSpeed());
                    wifiRssiDbm = wi.getRssi();
                }
            }
        } catch (Exception ignored) {
        }

        try {
            BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
            hasBluetooth = bt != null || pm.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH);
            if (bt != null) {
                hasBle5Phy = bt.isLe2MPhySupported();
            }
        } catch (Throwable ignored) {
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                BiometricManager bm = (BiometricManager) getSystemService(Context.BIOMETRIC_SERVICE);
                if (bm != null) {
                    int canAuth = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                            ? bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                            : bm.canAuthenticate();
                    if (canAuth == BiometricManager.BIOMETRIC_SUCCESS) biometricHwStatus = "OK";
                    else if (canAuth == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) biometricHwStatus = "NO_ENROLLED";
                    else if (canAuth == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) biometricHwStatus = "HW_UNAVAILABLE";
                    else biometricHwStatus = "NONE";
                }
            } else {
                FingerprintManager fm = (FingerprintManager) getSystemService(Context.FINGERPRINT_SERVICE);
                if (fm != null) {
                    if (!fm.isHardwareDetected()) biometricHwStatus = "NONE";
                    else if (!fm.hasEnrolledFingerprints()) biometricHwStatus = "NO_ENROLLED";
                    else biometricHwStatus = "OK";
                }
            }
        } catch (Throwable ignored) {
        }

        cameraIdList.clear();
        if (cameraManager != null) {
            StringBuilder camSummary = new StringBuilder();
            try {
                String[] ids = cameraManager.getCameraIdList();
                cameraModuleCount = ids.length;
                for (String id : ids) {
                    cameraIdList.add(id);
                    CameraCharacteristics cc = cameraManager.getCameraCharacteristics(id);
                    Boolean flash = cc.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    Integer facing = cc.get(CameraCharacteristics.LENS_FACING);
                    if (Boolean.TRUE.equals(flash)
                            && facing != null
                            && facing == CameraCharacteristics.LENS_FACING_BACK
                            && rearTorchCameraId == null) {
                        rearTorchCameraId = id;
                    }
                    boolean thisOis = false;
                    int[] oisModes = cc.get(
                            CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION);
                    if (oisModes != null) {
                        for (int m : oisModes) {
                            if (m == CameraCharacteristics.LENS_OPTICAL_STABILIZATION_MODE_ON) {
                                hasHardwareOis = true;
                                thisOis = true;
                            }
                        }
                    }

                    double mp = 0.0;
                    StreamConfigurationMap map = cc.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                    if (map != null) {
                        Size[] sizes = map.getOutputSizes(android.graphics.ImageFormat.JPEG);
                        if (sizes != null) {
                            long maxPx = 0;
                            for (Size s : sizes) {
                                long px = (long) s.getWidth() * s.getHeight();
                                if (px > maxPx) maxPx = px;
                            }
                            mp = Math.round((maxPx / 1_000_000.0) * 10.0) / 10.0;
                        }
                    }
                    float[] apertures = cc.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES);
                    String fStr = (apertures != null && apertures.length > 0)
                            ? String.format(Locale.US, " f/%.1f", apertures[0])
                            : "";
                    String side = (facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT)
                            ? "Ön"
                            : "Arka";
                    if (facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT) {
                        frontCameraCount++;
                    }
                    if (camSummary.length() > 0) camSummary.append(" • ");
                    camSummary.append(String.format(Locale.US, "#%s(%s %.1fMP%s%s)",
                            id, side, mp, fStr, thisOis ? " OIS" : ""));
                }
                cameraDetailsSummary = camSummary.toString();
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

    private void openGhostTouchVerifyMode() {
        rootContainer.removeAllViews();
        rootContainer.addView(ghostTouchView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        enterImmersiveFullscreen(false);
        ghostTouchView.startSession();
    }

    private void probeWidevineDrm() {
        MediaDrm drm = null;
        try {
            UUID widevineUuid = new UUID(0xEDEF8BA979D64ACEL, 0xA3C827DCD51D21EDL);
            if (!MediaDrm.isCryptoSchemeSupported(widevineUuid)) return;
            drm = new MediaDrm(widevineUuid);
            String lvl = drm.getPropertyString("securityLevel");
            String sysId = drm.getPropertyString("systemId");
            widevineLevel = lvl != null ? lvl.trim() : "";
            widevineSystemId = sysId != null ? sysId.trim() : "";
        } catch (Throwable ignored) {
            widevineLevel = "";
            widevineSystemId = "";
        } finally {
            if (drm != null) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        drm.close();
                    } else {
                        drm.release();
                    }
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private void probeUserCaCerts() {
        userCaCertCount = 0;
        userCaCertSubjects.clear();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidCAStore");
            ks.load(null, null);
            Enumeration<String> aliases = ks.aliases();
            while (aliases != null && aliases.hasMoreElements()) {
                String alias = aliases.nextElement();
                if (alias != null && alias.startsWith("user:")) {
                    userCaCertCount++;
                    if (userCaCertSubjects.size() < 10) {
                        try {
                            Certificate cert = ks.getCertificate(alias);
                            if (cert instanceof X509Certificate) {
                                String subj = ((X509Certificate) cert).getSubjectX500Principal().getName();
                                if (subj != null && !subj.trim().isEmpty()) {
                                    userCaCertSubjects.add(subj.trim().length() > 120
                                            ? subj.trim().substring(0, 120)
                                            : subj.trim());
                                }
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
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

    private void probeDisplayRefreshAndMultiDisplay() {
        try {
            DisplayManager dm = (DisplayManager) getSystemService(Context.DISPLAY_SERVICE);
            if (dm != null) {
                Display[] displays = dm.getDisplays();
                displayCount = displays != null ? Math.max(1, displays.length) : 1;
            }
        } catch (Throwable ignored) {
        }
        try {
            float peak = Settings.System.getFloat(getContentResolver(), "peak_refresh_rate", 0f);
            if (peak > 0f) {
                displayRefreshSettingHz = peak;
            } else {
                Display d = getWindowManager().getDefaultDisplay();
                if (d != null) displayRefreshSettingHz = d.getRefreshRate();
            }
        } catch (Throwable ignored) {
            try {
                Display d = getWindowManager().getDefaultDisplay();
                if (d != null) displayRefreshSettingHz = d.getRefreshRate();
            } catch (Throwable ignored2) {
            }
        }
    }

    private void probeSimNetworkLock() {
        try {
            TelephonyManager tm = (TelephonyManager) getSystemService(Context.TELEPHONY_SERVICE);
            if (tm != null) {
                simStateCode = tm.getSimState();
                simNetworkLocked = (simStateCode == TelephonyManager.SIM_STATE_NETWORK_LOCKED);
            }
        } catch (Throwable ignored) {
        }
    }

    private void startGnssProbe() {
        try {
            gnssPermissionGranted = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (!gnssPermissionGranted) return;
            if (locationManager == null) {
                locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            }
            if (locationManager == null) return;
            if (gnssCallback == null) {
                gnssCallback = new GnssStatus.Callback() {
                    @Override
                    public void onSatelliteStatusChanged(GnssStatus status) {
                        if (status == null) return;
                        int count = status.getSatelliteCount();
                        int used = 0;
                        float maxCn0 = 0f;
                        float sumCn0 = 0f;
                        int cn0Count = 0;
                        for (int i = 0; i < count; i++) {
                            if (status.usedInFix(i)) used++;
                            float cn0 = status.getCn0DbHz(i);
                            if (cn0 > 0f) {
                                if (cn0 > maxCn0) maxCn0 = cn0;
                                sumCn0 += cn0;
                                cn0Count++;
                            }
                        }
                        boolean changed = (count > gnssVisibleSatellites || used > gnssUsedSatellites
                                || maxCn0 > gnssMaxCn0DbHz + 1f);
                        gnssVisibleSatellites = Math.max(gnssVisibleSatellites, count);
                        gnssUsedSatellites = Math.max(gnssUsedSatellites, used);
                        gnssMaxCn0DbHz = Math.max(gnssMaxCn0DbHz, maxCn0);
                        if (cn0Count > 0) {
                            gnssAvgCn0DbHz = Math.round((sumCn0 / cn0Count) * 10f) / 10f;
                        }
                        if (changed) scheduleTelemetrySync(false);
                    }
                };
            }
            locationManager.registerGnssStatusCallback(gnssCallback, mainHandler);
        } catch (Throwable ignored) {
        }
    }

    private void stopGnssProbe() {
        try {
            if (locationManager != null && gnssCallback != null) {
                locationManager.unregisterGnssStatusCallback(gnssCallback);
            }
        } catch (Throwable ignored) {
        }
    }

    private void enableNfcReader() {
        try {
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(this);
            if (nfc != null && nfc.isEnabled()) {
                int flags = NfcAdapter.FLAG_READER_NFC_A
                        | NfcAdapter.FLAG_READER_NFC_B
                        | NfcAdapter.FLAG_READER_NFC_F
                        | NfcAdapter.FLAG_READER_NFC_V
                        | NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS;
                nfc.enableReaderMode(this, (Tag tag) -> {
                    if (tag == null) return;
                    byte[] id = tag.getId();
                    StringBuilder sb = new StringBuilder();
                    if (id != null) {
                        for (byte b : id) sb.append(String.format(Locale.US, "%02X", b & 0xFF));
                    }
                    nfcTagDetected = true;
                    nfcTagUidHex = sb.toString();
                    try {
                        if (vibrator != null && vibrator.hasVibrator()) {
                            vibrator.vibrate(VibrationEffect.createOneShot(120, VibrationEffect.DEFAULT_AMPLITUDE));
                        }
                    } catch (Throwable ignored) {
                    }
                    scheduleTelemetrySync(true);
                }, flags, null);
            }
        } catch (Throwable ignored) {
        }
    }

    private void disableNfcReader() {
        try {
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(this);
            if (nfc != null) nfc.disableReaderMode(this);
        } catch (Throwable ignored) {
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        running = true;
        lastFpsNs = 0L;
        frameCounter = 0;
        fpsMeasureUntilMs = System.currentTimeMillis() + 3500L;
        Choreographer.getInstance().postFrameCallback(frameCallback);
        registerHardwareSensors();
        startGnssProbe();
        enableNfcReader();
        if (!batteryReceiverRegistered) {
            try {
                registerReceiver(batteryReceiver, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                batteryReceiverRegistered = true;
            } catch (Throwable ignored) {
            }
        }
        scheduleTelemetrySync(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        running = false;
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        stopGnssProbe();
        disableNfcReader();
        if (batteryReceiverRegistered) {
            try {
                unregisterReceiver(batteryReceiver);
            } catch (Throwable ignored) {
            }
            batteryReceiverRegistered = false;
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
        Sensor mag = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (mag != null) {
            hasMagnetometer = true;
            sensorManager.registerListener(this, mag, SensorManager.SENSOR_DELAY_UI);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Sensor hinge = sensorManager.getDefaultSensor(Sensor.TYPE_HINGE_ANGLE);
            if (hinge != null) {
                hasHingeSensor = true;
                sensorManager.registerListener(this, hinge, SensorManager.SENSOR_DELAY_UI);
            }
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
            if (captureStressAccel) {
                if (mag < stressAccelMin) stressAccelMin = mag;
                if (mag > stressAccelMax) stressAccelMax = mag;
            }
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
        } else if (type == Sensor.TYPE_MAGNETIC_FIELD) {
            float magUt = (float) Math.sqrt(
                    event.values[0] * event.values[0]
                            + event.values[1] * event.values[1]
                            + event.values[2] * event.values[2]);
            magneticFieldUt = Math.round(magUt * 10f) / 10f;
            if (!magnetometerPassed && magUt >= 18f && magUt <= 85f) {
                magnetometerPassed = true;
                importantChange = true;
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && type == Sensor.TYPE_HINGE_ANGLE) {
            float deg = event.values[0];
            hingeAngleDeg = Math.round(deg * 10f) / 10f;
            if (deg < hingeMinAngleDeg) hingeMinAngleDeg = deg;
            if (deg > hingeMaxAngleDeg) hingeMaxAngleDeg = deg;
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
        tvGuide.setText(guideText);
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
        Button btnPass = styledButton("Sağlam ✅", "#15803D");
        btnPass.setLayoutParams(lp1);
        btnPass.setOnClickListener(v -> {
            onPass.run();
            refreshDashboardLabels();
            scheduleTelemetrySync(true);
        });

        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        Button btnFail = styledButton("Kusurlu ❌", "#B91C1C");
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
        headerTitle.setText("SamCheck Telefon Kontrolü");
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

        // 0. Automatic Full Stress & Hardware Self-Test Card (v3.0)
        card0Stress = createCard(
                "Otomatik test (yaklaşık 3 dakika)",
                "Telefon kendi kendini ölçer: kameralar, fener, titreşim, hoparlör, ahize, mikrofonlar, sensörler, hafıza, depolama ve pil. Bir şey istediğinde (tuşa basmak, kabloyu çıkarmak gibi) titrer ve ekranda yazar; sadece onu yapın. Otomatik doğrulanan maddeler aşağıdaki listeden kendiliğinden kalkar.");
        card0Stress.setBackground(roundedBox("#101D33", "#0284C7", 14));
        tvStressStatus = createStatusLine();
        card0Stress.addView(tvStressStatus);
        stressProgressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        stressProgressBar.setMax(100);
        stressProgressBar.setProgress(0);
        LinearLayout.LayoutParams spbLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(12));
        spbLp.bottomMargin = dp(8);
        stressProgressBar.setLayoutParams(spbLp);
        card0Stress.addView(stressProgressBar);
        Button btnAutoStress = styledButton("OTOMATİK TESTİ BAŞLAT", "#0284C7");
        btnAutoStress.setOnClickListener(v -> runAutoFullStressSuite());
        card0Stress.addView(btnAutoStress);
        container.addView(card0Stress);

        // Summary of what the phone already verified by itself
        cardAutoSummary = createCard(
                "Telefonun kendisinin doğruladıkları",
                "Bu maddelere bakmanıza gerek yok. Yine de bir sorun fark ederseniz 'Göster'e basıp ilgili maddede Kusurlu seçebilirsiniz.");
        cardAutoSummary.setBackground(roundedBox("#10241D", "#22C55E", 14));
        tvAutoSummary = createStatusLine();
        cardAutoSummary.addView(tvAutoSummary);
        btnToggleAutoCards = styledButton("Göster", "#1E293B");
        btnToggleAutoCards.setOnClickListener(v -> {
            showAutoCards = !showAutoCards;
            refreshDashboardLabels();
        });
        cardAutoSummary.addView(btnToggleAutoCards);
        cardAutoSummary.setVisibility(View.GONE);
        container.addView(cardAutoSummary);

        TextView manualHeader = new TextView(this);
        manualHeader.setText("Sizin bakmanız gerekenler");
        manualHeader.setTextColor(Color.WHITE);
        manualHeader.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        manualHeader.setTypeface(Typeface.DEFAULT_BOLD);
        manualHeader.setPadding(0, dp(6), 0, dp(8));
        container.addView(manualHeader);

        LinearLayout.LayoutParams halfLeft = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        halfLeft.rightMargin = dp(6);
        LinearLayout.LayoutParams halfRight = new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);

        // 1. AMOLED & Screen Originality
        card1Amoled = createCard(
                "Ekran: leke, yanık, ışık sızması",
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
                "Dokunmatik ekran",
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
                "Yakınlık, ışık ve hareket sensörleri",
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
                "Üst ahize ve ana hoparlör",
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
                "Mikrofon",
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
                "Ses tuşları (+ / −) ve titreşim",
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
                "Kameralar, fener ve IMEI",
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
                "Kasa, alt çerçeve ve sızdırmazlık",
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
        return v ? "SAĞLAM ✅" : "KUSURLU ❌";
    }

    private static final String[] CARD_NAMES = {
            "Ekran", "Dokunmatik", "Sensörler", "Ahize ve hoparlör",
            "Mikrofon", "Ses tuşları ve titreşim", "Kameralar ve fener", "Kasa sızdırmazlığı"
    };

    /**
     * True when the phone's own measurements show the item works, so no Sağlam/Kusurlu tap is
     * needed. Keep in sync with automaticEvidence() in src/shared/apkVerdicts.ts.
     */
    private boolean autoEvidence(int idx) {
        switch (idx) {
            case 1: return touchGridCompleted && maxTouchPoints >= 5;
            case 2: return proximityPassed && (lightPassed || gyroPassed);
            case 3: return Boolean.TRUE.equals(acousticLoopbackPassed) && Boolean.TRUE.equals(earpieceAutoPassed);
            case 4: return (Boolean.TRUE.equals(acousticLoopbackPassed) && !Boolean.FALSE.equals(topMicAutoPassed))
                    || micAutoPassed;
            case 5: return volumeUpPressed && volumeDownPressed
                    && (Boolean.TRUE.equals(vibrationAutoVerified) || vibrationTriggered);
            case 6: return Boolean.TRUE.equals(cameraLiveOpenPassed) && Boolean.TRUE.equals(torchAutoVerified);
            case 7: return barometerSealAutoPassed;
            default: return false; // screen burn-in / light bleed needs human eyes
        }
    }

    /** Verified automatically and not overruled by a "Kusurlu" tap. */
    private boolean autoDone(int idx, Boolean verdict) {
        return !Boolean.FALSE.equals(verdict) && autoEvidence(idx);
    }

    private String autoBadge(boolean auto, Boolean v) {
        return auto ? "OTOMATİK DOĞRULANDI ✅" : badge(v);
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

        Boolean[] all = {
                amoledVerdict, touchVerdict, sensorsVerdict, audioVerdict,
                micVerdict, keysVibVerdict, cameraTorchVerdict, bodySealVerdict
        };
        LinearLayout[] cards = {
                card1Amoled, card2Touch, card3Sensors, card4Audio,
                card5Mic, card6KeysVib, card7Camera, card8BodySeal
        };
        boolean[] auto = new boolean[8];
        int autoCount = 0, manualCount = 0, manualDone = 0;
        StringBuilder autoNames = new StringBuilder();
        for (int i = 0; i < 8; i++) {
            auto[i] = autoDone(i, all[i]);
            if (auto[i]) {
                autoCount++;
                autoNames.append("• ").append(CARD_NAMES[i]).append('\n');
            } else {
                manualCount++;
                if (all[i] != null) manualDone++;
            }
            if (cards[i] != null) {
                cards[i].setVisibility(auto[i] && !showAutoCards ? View.GONE : View.VISIBLE);
            }
        }
        if (cardAutoSummary != null) {
            cardAutoSummary.setVisibility(autoCount > 0 ? View.VISIBLE : View.GONE);
            tvAutoSummary.setText(autoNames.toString().trim());
            btnToggleAutoCards.setText(showAutoCards ? "Gizle" : "Göster (" + autoCount + ")");
        }

        tvSyncStatus.setText(lastHttpSyncOk
                ? "Bilgisayara USB Canlı Geri Bildirim: AKTİF ✅ (" + lastSyncTimeStr + ")"
                : "USB Dosya + Tünel Geri Bildirimi Hazır (" + lastSyncTimeStr + ")");
        tvProgressOverall.setText(manualDone >= manualCount
                ? "Otomatik doğrulanan: " + autoCount + "  •  Bakmanız gerekenler bitti ✅"
                : "Otomatik doğrulanan: " + autoCount + "  •  Bakmanız gereken: "
                        + (manualCount - manualDone) + " madde  •  Sonuçlar bilgisayara anında gider");

        if (tvStressStatus != null) {
            if (autoStressRunning) {
                tvStressStatus.setText(String.format(Locale.US,
                        "DURUM: ÇALIŞIYOR (%%%d)\n• Aşama: %s",
                        autoStressProgress, autoStressStage));
                stressProgressBar.setProgress(autoStressProgress);
                card0Stress.setBackground(roundedBox("#101D33", "#38BDF8", 14));
            } else if (autoStressCompleted) {
                tvStressStatus.setText(String.format(Locale.US,
                        "TAMAMLANDI ✅\n• Kameralar: %s  • Fener: %s  • Titreşim: %s\n• Hoparlör: %s  • Üst ahize: %s  • Üst mikrofon: %s\n• Ses tuşları: %s\n• Hafıza: %s  • Depolama: %s\n• Pil: %s\nAyrıntı: CPU %d (kısma %%%d) • Isı +%.1f °C • Depolama %.0f/%.0f MB/s • RAM %.0f MB/s",
                        Boolean.TRUE.equals(cameraLiveOpenPassed) ? "✅ (" + cameraLiveOpenedCount + ")" : "❌",
                        okMark(torchAutoVerified), okMark(vibrationAutoVerified),
                        okMark(acousticLoopbackPassed), okMark(earpieceAutoPassed), okMark(topMicAutoPassed),
                        volumeUpPressed && volumeDownPressed ? "✅"
                                : (!guidedStageDone ? "—"
                                        : volumeDownPressed ? "Ses + algılanmadı ⚠️ (tuş bozuk olabilir)"
                                        : volumeUpPressed ? "Ses − algılanmadı ⚠️ (tuş bozuk olabilir)"
                                        : "algılanmadı ⚠️ (tuşlar bozuk olabilir)"),
                        integrityLabel(ramIntegrityOk), integrityLabel(storageIntegrityOk),
                        stressVoltSagMv > 0 ? "voltaj düşüşü " + stressVoltSagMv + " mV" + (stressVoltSagMv >= 280 ? " ❌" : stressVoltSagMv >= 200 ? " ⚠️" : " ✅")
                                : "ölçülemedi",
                        cpuStressScore, cpuThrottlePercent, stressTempDeltaC,
                        storageWriteMbps, storageReadMbps, ramBandwidthMbps));
                stressProgressBar.setProgress(100);
                boolean anyStressCrit = Boolean.FALSE.equals(storageIntegrityOk)
                        || Boolean.FALSE.equals(ramIntegrityOk)
                        || Boolean.FALSE.equals(cameraLiveOpenPassed)
                        || stressVoltSagMv >= 280;
                card0Stress.setBackground(anyStressCrit
                        ? roundedBox("#281319", "#EF4444", 14)
                        : roundedBox("#10241D", "#22C55E", 14));
            } else {
                tvStressStatus.setText(String.format(Locale.US,
                        "Hazır. Başlatmak için aşağıdaki düğmeye basın.\nCihaz: %s • %d çekirdek • %.1f GB RAM • Ekran en fazla %s",
                        socModel, cpuCores, totalRamMb / 1024.0,
                        maxSupportedModeHz > 0 ? maxSupportedModeHz + " Hz" : "-"));
                stressProgressBar.setProgress(0);
                card0Stress.setBackground(roundedBox("#101D33", "#0284C7", 14));
            }
        }

        tvAmoledStatus.setText(String.format(Locale.US,
                "Sonuç: %s\nEkran: %.2f inç (%.0f×%.0f DPI) • %d Hz • DCI-P3: %s • HDR: %s",
                badge(amoledVerdict), physicalInches, exactXdpi, exactYdpi, liveChoreographerHz,
                isWideColorGamut ? "Var" : "Standart", isHdrSupported ? "Var" : "Yok"));
        highlightCard(card1Amoled, amoledVerdict);

        tvTouchStatus.setText(String.format(Locale.US,
                "Sonuç: %s\nAlgılanan Çoklu Dokunuş: %d Parmak • X-Izgara: %%%d • 5+ Parmak Sürücüsü: %s",
                autoBadge(auto[1], touchVerdict), maxTouchPoints, touchGridPercent,
                hasJazzhandMultitouch ? "Var ✅" : "Kısıtlı"));
        highlightCard(card2Touch, auto[1] ? Boolean.TRUE : touchVerdict);

        tvSensorsStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Yakınlık: %s (%.1f cm)  • Işık: %s (%.0f lx)\n• Jiroskop: %s  • İvmeölçer: %s",
                autoBadge(auto[2], sensorsVerdict),
                !hasProximity ? "Yok" : (proximityPassed ? "SAĞLAM ✅" : "El yaklaştırın"),
                Math.max(0f, currentProximityCm),
                !hasLight ? "Yok" : (lightPassed ? "SAĞLAM ✅" : "Işık değiştirin"),
                Math.max(0f, currentLux),
                !hasGyro ? "Yok" : (gyroPassed ? "SAĞLAM ✅" : "Sallayın"),
                !hasAccel ? "Yok" : (accelPassed ? "SAĞLAM ✅" : "Sallayın")));
        highlightCard(card3Sensors, auto[2] ? Boolean.TRUE : sensorsVerdict);

        tvAudioStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Üst Ahize: %s  • Ana Hoparlör: %s",
                autoBadge(auto[3], audioVerdict),
                earpiecePlayed ? "Çalındı ✅" : "Henüz çalınmadı",
                speakerPlayed ? "Çalındı ✅" : "Henüz çalınmadı"));
        highlightCard(card4Audio, auto[3] ? Boolean.TRUE : audioVerdict);

        tvMicStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Durum: %s • Tepe Seviye: %.1f dB",
                autoBadge(auto[4], micVerdict),
                !micPermissionError.isEmpty()
                        ? micPermissionError
                        : (micTesting ? "DİNLENİYOR... Şimdi konuşun!" : (micAutoPassed ? "Ses Algılandı ✅" : "Bekleniyor")),
                maxMicDb));
        micProgressBar.setProgress(Math.min(95, (int) Math.round(micTesting ? currentMicDb : maxMicDb)));
        highlightCard(card5Mic, auto[4] ? Boolean.TRUE : micVerdict);

        tvKeysVibStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• [Ses + %s]   [Ses - %s]   [Titreşim %s]",
                autoBadge(auto[5], keysVibVerdict),
                volumeUpPressed ? "✅" : "⏳",
                volumeDownPressed ? "✅" : "⏳",
                vibrationTriggered ? "✅" : "⏳"));
        highlightCard(card6KeysVib, auto[5] ? Boolean.TRUE : keysVibVerdict);

        tvCameraStatus.setText(String.format(Locale.US,
                "Sonuç: %s\n• Kamera Sayısı: %d • Donanımsal OIS: %s • Fener: %s",
                autoBadge(auto[6], cameraTorchVerdict),
                cameraModuleCount,
                hasHardwareOis ? "Var ✅" : "Yok/Dijital",
                torchActive ? "AÇIK 🔦" : (torchTested ? "Denendi ✅" : "Kapalı")));
        highlightCard(card7Camera, auto[6] ? Boolean.TRUE : cameraTorchVerdict);

        if (hasBarometer) {
            tvBodySealStatus.setText(String.format(Locale.US,
                    "Sonuç: %s\n• Barometre: %.2f hPa • Sıkıştırma Farkı: +%.2f hPa %s",
                    autoBadge(auto[7], bodySealVerdict), currentHpa, maxDeltaHpa,
                    barometerSealAutoPassed ? "(Conta Sağlam ✅)" : "(Kasayı sıkın)"));
        } else {
            tvBodySealStatus.setText(String.format(Locale.US,
                    "Sonuç: %s\n• Bu modelde donanımsal barometre yok; kasa ve alt çerçeveyi gözle onaylayın.",
                    badge(bodySealVerdict)));
        }
        highlightCard(card8BodySeal, auto[7] ? Boolean.TRUE : bodySealVerdict);
    }

    /**
     * {voltageMv, tempTenthsC, levelPct, plugged(0/1), currentMa(+charge / -discharge)}.
     * The sticky ACTION_BATTERY_CHANGED voltage can be many seconds old, so the live sysfs value
     * is preferred when readable.
     */
    private int[] readBatterySnapshot() {
        int voltMv = 0;
        int tempTenths = 0;
        int level = 0;
        int plugged = 0;
        int currentMa = 0;
        try {
            Intent batIntent = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batIntent != null) {
                voltMv = batIntent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0);
                if (voltMv > 100000) voltMv = Math.round(voltMv / 1000f);
                tempTenths = batIntent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0);
                level = batIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, 0);
                plugged = batIntent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 ? 1 : 0;
            }
        } catch (Exception ignored) {
        }
        int liveMv = readSysfsInt("/sys/class/power_supply/battery/voltage_now");
        if (liveMv > 0) {
            voltMv = liveMv > 100000 ? Math.round(liveMv / 1000f) : liveMv;
            stressVoltSource = "sysfs";
        } else {
            stressVoltSource = "broadcast";
        }
        try {
            BatteryManager bm = (BatteryManager) getSystemService(Context.BATTERY_SERVICE);
            if (bm != null) {
                int cur = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW);
                if (cur != Integer.MIN_VALUE) {
                    currentMa = Math.abs(cur) > 20000 ? Math.round(cur / 1000f) : cur;
                }
            }
        } catch (Exception ignored) {
        }
        return new int[]{voltMv, tempTenths, level, plugged, currentMa};
    }

    private int readSysfsInt(String path) {
        try (BufferedReader br = new BufferedReader(new FileReader(path))) {
            String line = br.readLine();
            return line == null ? 0 : Integer.parseInt(line.trim());
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * Android Key Attestation: the phone's secure hardware signs a certificate chain that states
     * whether the bootloader is locked and the boot was verified. Unlike getprop values, this
     * cannot be faked by hidden root (Magisk resetprop); the PC verifies the chain.
     */
    private void runKeyAttestation(String challengeHex) {
        final String alias = "samcheck_attest";
        attestationError = "";
        try {
            byte[] challenge = new byte[challengeHex.length() / 2];
            for (int i = 0; i < challenge.length; i++) {
                challenge[i] = (byte) Integer.parseInt(challengeHex.substring(i * 2, i * 2 + 2), 16);
            }
            KeyPairGenerator kpg = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            kpg.initialize(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setAttestationChallenge(challenge)
                    .build());
            kpg.generateKeyPair();
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            Certificate[] chain = ks.getCertificateChain(alias);
            JSONArray arr = new JSONArray();
            if (chain != null) {
                for (Certificate c : chain) {
                    arr.put(Base64.encodeToString(c.getEncoded(), Base64.NO_WRAP));
                }
            }
            try {
                ks.deleteEntry(alias);
            } catch (Exception ignored) {
            }
            attestationChain = arr;
            attestationChallengeHex = challengeHex.toLowerCase(Locale.US);
        } catch (Throwable t) {
            attestationChain = null;
            attestationChallengeHex = challengeHex.toLowerCase(Locale.US);
            attestationError = t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage());
        }
        scheduleTelemetrySync(true);
    }

    private void updateStressProgress(int progress, String stage) {
        autoStressProgress = progress;
        autoStressStage = stage;
        mainHandler.post(this::refreshDashboardLabels);
        scheduleTelemetrySync(true);
    }

    private double computeGoertzelMagnitude(short[] samples, int len, int sampleRate, double targetFreq) {
        double k = (len * targetFreq) / sampleRate;
        double omega = (2.0 * Math.PI * k) / len;
        double cosine = Math.cos(omega);
        double coeff = 2.0 * cosine;
        double q0 = 0, q1 = 0, q2 = 0;
        for (int i = 0; i < len; i++) {
            q0 = coeff * q1 - q2 + samples[i];
            q2 = q1;
            q1 = q0;
        }
        return Math.sqrt(Math.max(0.0, q1 * q1 + q2 * q2 - q1 * q2 * coeff));
    }

    private void runAutoCameraLiveOpenStage() {
        cameraLiveError = "";
        cameraLiveOpenedCount = 0;
        if (cameraManager == null || cameraIdList.isEmpty()) {
            cameraLiveOpenPassed = false;
            cameraLiveError = "Kamera yöneticisi bulunamadı";
            return;
        }
        if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            cameraLiveOpenPassed = null;
            cameraLiveError = "Kamera izni verilmedi";
            return;
        }

        List<String[]> targets = new ArrayList<>(); // {logicalId, physicalIdOrEmpty}
        Set<String> seenPairs = new LinkedHashSet<>();
        for (String id : cameraIdList) {
            if (seenPairs.add(id + ":")) {
                targets.add(new String[]{id, ""});
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                try {
                    CameraCharacteristics cc = cameraManager.getCameraCharacteristics(id);
                    Set<String> physIds = cc.getPhysicalCameraIds();
                    if (physIds != null && !physIds.isEmpty()) {
                        for (String pid : physIds) {
                            if (pid != null && !pid.isEmpty() && !pid.equals(id) && seenPairs.add(id + ":" + pid)) {
                                targets.add(new String[]{id, pid});
                            }
                        }
                    }
                } catch (Throwable ignored) {
                }
            }
        }
        if (targets.isEmpty()) targets.add(new String[]{cameraIdList.get(0), ""});

        physicalCameraTotalCount = targets.size();
        physicalCameraOpenedCount = 0;
        physicalCameraAfSupportedCount = 0;
        physicalCameraAfPassedCount = 0;
        StringBuilder reportSb = new StringBuilder();
        StringBuilder failedSb = new StringBuilder();

        HandlerThread ht = new HandlerThread("SamCheckCamProbe");
        ht.start();
        Handler camHandler = new Handler(ht.getLooper());
        boolean primaryBackOk = false;
        boolean primaryFrontOk = false;
        boolean hasBackTarget = false;
        boolean hasFrontTarget = false;
        try {
            for (String[] pair : targets) {
                final String logicalId = pair[0];
                final String physId = pair[1];
                final String labelId = physId.isEmpty() ? logicalId : (logicalId + "." + physId);
                boolean isFront = false;
                boolean supportsAf = false;
                try {
                    CameraCharacteristics cc = cameraManager.getCameraCharacteristics(
                            physId.isEmpty() ? logicalId : physId);
                    Integer facing = cc.get(CameraCharacteristics.LENS_FACING);
                    isFront = (facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT);
                    int[] afModes = cc.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
                    if (afModes != null) {
                        for (int m : afModes) {
                            if (m == CameraMetadata.CONTROL_AF_MODE_AUTO
                                    || m == CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE) {
                                supportsAf = true;
                                break;
                            }
                        }
                    }
                } catch (Throwable ignored) {
                }
                if (physId.isEmpty()) {
                    if (isFront) hasFrontTarget = true;
                    else hasBackTarget = true;
                }
                if (supportsAf) physicalCameraAfSupportedCount++;

                final boolean[] frameOk = {false};
                final boolean[] afOk = {false};
                final CountDownLatch openLatch = new CountDownLatch(1);
                final CameraDevice[] devHolder = {null};
                ImageReader reader = null;
                try {
                    reader = ImageReader.newInstance(320, 240, ImageFormat.YUV_420_888, 2);
                    final CountDownLatch frameLatch = new CountDownLatch(1);
                    reader.setOnImageAvailableListener(r -> {
                        Image img = null;
                        try {
                            img = r.acquireLatestImage();
                            if (img != null) {
                                frameOk[0] = true;
                                frameLatch.countDown();
                            }
                        } catch (Throwable ignored) {
                        } finally {
                            if (img != null) {
                                try {
                                    img.close();
                                } catch (Throwable ignored) {
                                }
                            }
                        }
                    }, camHandler);

                    cameraManager.openCamera(logicalId, new CameraDevice.StateCallback() {
                        @Override
                        public void onOpened(CameraDevice camera) {
                            devHolder[0] = camera;
                            openLatch.countDown();
                        }

                        @Override
                        public void onDisconnected(CameraDevice camera) {
                            try {
                                camera.close();
                            } catch (Exception ignored) {
                            }
                            openLatch.countDown();
                        }

                        @Override
                        public void onError(CameraDevice camera, int error) {
                            cameraLiveError = "Kamera #" + labelId + " hata kodu: " + error;
                            try {
                                camera.close();
                            } catch (Exception ignored) {
                            }
                            openLatch.countDown();
                        }
                    }, camHandler);

                    if (openLatch.await(2200, TimeUnit.MILLISECONDS) && devHolder[0] != null) {
                        final CameraDevice cam = devHolder[0];
                        final CountDownLatch sessionLatch = new CountDownLatch(1);
                        final CameraCaptureSession[] sessHolder = {null};
                        CameraCaptureSession.StateCallback sessCb = new CameraCaptureSession.StateCallback() {
                            @Override
                            public void onConfigured(CameraCaptureSession session) {
                                sessHolder[0] = session;
                                sessionLatch.countDown();
                            }

                            @Override
                            public void onConfigureFailed(CameraCaptureSession session) {
                                sessionLatch.countDown();
                            }
                        };

                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            OutputConfiguration outCfg = new OutputConfiguration(reader.getSurface());
                            if (!physId.isEmpty()) {
                                outCfg.setPhysicalCameraId(physId);
                            }
                            SessionConfiguration sc = new SessionConfiguration(
                                    SessionConfiguration.SESSION_REGULAR,
                                    Collections.singletonList(outCfg),
                                    cmd -> camHandler.post(cmd),
                                    sessCb);
                            cam.createCaptureSession(sc);
                        } else {
                            cam.createCaptureSession(Collections.singletonList(reader.getSurface()), sessCb, camHandler);
                        }

                        if (sessionLatch.await(2000, TimeUnit.MILLISECONDS) && sessHolder[0] != null) {
                            CaptureRequest.Builder req = cam.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                            req.addTarget(reader.getSurface());
                            if (supportsAf) {
                                req.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_AUTO);
                                req.set(CaptureRequest.CONTROL_AF_TRIGGER, CaptureRequest.CONTROL_AF_TRIGGER_START);
                            }
                            final CountDownLatch afLatch = new CountDownLatch(1);
                            sessHolder[0].setRepeatingRequest(req.build(), new CameraCaptureSession.CaptureCallback() {
                                @Override
                                public void onCaptureCompleted(CameraCaptureSession session, CaptureRequest request, TotalCaptureResult result) {
                                    Integer afState = result.get(CaptureResult.CONTROL_AF_STATE);
                                    if (afState != null && (afState == CaptureResult.CONTROL_AF_STATE_FOCUSED_LOCKED
                                            || afState == CaptureResult.CONTROL_AF_STATE_PASSIVE_FOCUSED
                                            || afState == CaptureResult.CONTROL_AF_STATE_ACTIVE_SCAN
                                            || afState == CaptureResult.CONTROL_AF_STATE_NOT_FOCUSED_LOCKED)) {
                                        afOk[0] = true;
                                        afLatch.countDown();
                                    }
                                }
                            }, camHandler);

                            frameLatch.await(1800, TimeUnit.MILLISECONDS);
                            if (supportsAf) {
                                afLatch.await(1800, TimeUnit.MILLISECONDS);
                            }
                            try {
                                sessHolder[0].stopRepeating();
                                sessHolder[0].close();
                            } catch (Throwable ignored) {
                            }
                        }
                    }
                } catch (Throwable e) {
                    if (physId.isEmpty()) {
                        cameraLiveError = "Kamera #" + labelId + ": " + e.getMessage();
                    }
                } finally {
                    if (devHolder[0] != null) {
                        try {
                            devHolder[0].close();
                        } catch (Throwable ignored) {
                        }
                    }
                    if (reader != null) {
                        try {
                            reader.close();
                        } catch (Throwable ignored) {
                        }
                    }
                }

                if (frameOk[0]) {
                    physicalCameraOpenedCount++;
                    if (physId.isEmpty()) {
                        cameraLiveOpenedCount++;
                        if (isFront) primaryFrontOk = true;
                        else primaryBackOk = true;
                    }
                    if (supportsAf && afOk[0]) physicalCameraAfPassedCount++;
                    if (reportSb.length() > 0) reportSb.append(", ");
                    reportSb.append("#").append(labelId)
                            .append(isFront ? "(Ön" : "(Arka")
                            .append(supportsAf ? (afOk[0] ? " OK AF✓)" : " OK)") : " OK)");
                } else {
                    if (failedSb.length() > 0) failedSb.append(",");
                    failedSb.append(labelId);
                }
            }
        } finally {
            ht.quitSafely();
        }
        physicalCameraReport = reportSb.toString();
        physicalCameraFailedIds = failedSb.toString();
        cameraLiveOpenPassed = (!hasBackTarget || primaryBackOk) && (!hasFrontTarget || primaryFrontOk) && cameraLiveOpenedCount > 0;
    }

    private void runAutoVibrationAccelStage() {
        if (vibrator == null || !vibrator.hasVibrator() || !hasAccel) {
            vibrationAutoVerified = null;
            return;
        }
        try {
            stressAccelMin = Float.MAX_VALUE;
            stressAccelMax = 0f;
            captureStressAccel = true;
            Thread.sleep(350);
            float baseSpread = (stressAccelMax > stressAccelMin) ? (stressAccelMax - stressAccelMin) : 0f;

            stressAccelMin = Float.MAX_VALUE;
            stressAccelMax = 0f;
            vibrationTriggered = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(450, 255));
            } else {
                vibrator.vibrate(450);
            }
            Thread.sleep(500);
            captureStressAccel = false;
            float vibSpread = (stressAccelMax > stressAccelMin) ? (stressAccelMax - stressAccelMin) : 0f;
            float netDelta = Math.max(0f, vibSpread - baseSpread * 0.5f);
            vibrationAccelPeak = netDelta;
            vibrationAutoVerified = (netDelta >= 0.22f || vibSpread >= 0.40f);
            if (Boolean.TRUE.equals(vibrationAutoVerified) && volumeUpPressed && volumeDownPressed && keysVibVerdict == null) {
                keysVibVerdict = true;
            }
        } catch (Exception ignored) {
            captureStressAccel = false;
            vibrationAutoVerified = null;
        }
    }

    private void runAutoAcousticLoopbackStage() {
        if (audioManager == null) {
            acousticLoopbackPassed = null;
            return;
        }
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            acousticLoopbackPassed = null;
            return;
        }

        int prevMode = audioManager.getMode();
        boolean prevSpeaker = audioManager.isSpeakerphoneOn();
        int prevVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
        AudioTrack track = null;
        AudioRecord rec = null;
        try {
            int outRate = 24000;
            int outMs = 1400;
            int outSamples = (outRate * outMs) / 1000;
            short[] outPcm = new short[outSamples];
            for (int i = 0; i < outSamples; i++) {
                double s = 0.55 * Math.sin(2.0 * Math.PI * i * 1000.0 / outRate)
                        + 0.45 * Math.sin(2.0 * Math.PI * i * 2000.0 / outRate);
                outPcm[i] = (short) (s * 26000);
            }

            audioManager.setMode(AudioManager.MODE_NORMAL);
            audioManager.setSpeakerphoneOn(true);
            int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxVol * 4) / 5), 0);

            track = new AudioTrack(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build(),
                    new AudioFormat.Builder()
                            .setSampleRate(outRate)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    outPcm.length * 2,
                    AudioTrack.MODE_STATIC,
                    AudioManager.AUDIO_SESSION_ID_GENERATE);
            track.write(outPcm, 0, outPcm.length);

            int inRate = 16000;
            int minBuf = AudioRecord.getMinBufferSize(inRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minBuf <= 0) minBuf = 4096;
            rec = new AudioRecord(MediaRecorder.AudioSource.MIC, inRate,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf * 2, inRate * 2));

            short[] captured = new short[inRate + inRate / 4]; // 1.25 sec
            track.play();
            speakerPlayed = true;
            rec.startRecording();
            int offset = 0;
            long deadline = System.currentTimeMillis() + 1350;
            while (offset < captured.length && System.currentTimeMillis() < deadline) {
                int r = rec.read(captured, offset, Math.min(2048, captured.length - offset));
                if (r > 0) offset += r;
                else break;
            }
            rec.stop();

            if (offset > 2048) {
                // Skip initial 200ms transient
                int startIdx = Math.min(offset / 4, 3200);
                int winLen = offset - startIdx;
                short[] slice = new short[winLen];
                double sumSq = 0;
                for (int i = 0; i < winLen; i++) {
                    slice[i] = captured[startIdx + i];
                    sumSq += (double) slice[i] * slice[i];
                }
                double rms = Math.sqrt(sumSq / winLen);
                double db = rms > 1 ? Math.round(20.0 * Math.log10(rms) * 10.0) / 10.0 : 0.0;
                if (db > maxMicDb) maxMicDb = db;
                if (rms > 500) micAutoPassed = true;

                double sig = computeGoertzelMagnitude(slice, winLen, inRate, 1000.0)
                        + computeGoertzelMagnitude(slice, winLen, inRate, 2000.0);
                double noise = computeGoertzelMagnitude(slice, winLen, inRate, 1450.0)
                        + computeGoertzelMagnitude(slice, winLen, inRate, 2550.0) + 1.0;
                double snrDb = 20.0 * Math.log10(sig / noise);
                acousticToneSnrDb = snrDb;
                acousticLoopbackPassed = (snrDb >= 5.5 && db >= 46.0);
            } else {
                acousticLoopbackPassed = false;
            }
        } catch (Exception ignored) {
            acousticLoopbackPassed = false;
        } finally {
            try {
                if (rec != null) rec.release();
            } catch (Exception ignored) {
            }
            try {
                if (track != null) {
                    track.stop();
                    track.release();
                }
            } catch (Exception ignored) {
            }
            try {
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, prevVol, 0);
                audioManager.setSpeakerphoneOn(prevSpeaker);
                audioManager.setMode(prevMode);
            } catch (Exception ignored) {
            }
        }
    }

    /**
     * Plays a two-tone signal on the earpiece (call speaker) or the loudspeaker and records it with
     * the given microphone. Returns {snrDb, levelDb}, or null when it could not be measured.
     */
    private double[] playAndMeasureTone(boolean earpiece, int audioSource, double fA, double fB) {
        if (audioManager == null) return null;
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return null;
        }
        final int stream = earpiece ? AudioManager.STREAM_VOICE_CALL : AudioManager.STREAM_MUSIC;
        int prevMode = audioManager.getMode();
        boolean prevSpeaker = audioManager.isSpeakerphoneOn();
        int prevVol = audioManager.getStreamVolume(stream);
        AudioTrack track = null;
        AudioRecord rec = null;
        try {
            int outRate = 24000;
            int outSamples = (outRate * 1400) / 1000;
            short[] outPcm = new short[outSamples];
            for (int i = 0; i < outSamples; i++) {
                double v = 0.55 * Math.sin(2.0 * Math.PI * i * fA / outRate)
                        + 0.45 * Math.sin(2.0 * Math.PI * i * fB / outRate);
                outPcm[i] = (short) (v * 26000);
            }
            if (earpiece) {
                audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
                audioManager.setSpeakerphoneOn(false);
            } else {
                audioManager.setMode(AudioManager.MODE_NORMAL);
                audioManager.setSpeakerphoneOn(true);
            }
            int maxVol = audioManager.getStreamMaxVolume(stream);
            audioManager.setStreamVolume(stream, earpiece ? maxVol : Math.max(1, (maxVol * 4) / 5), 0);

            track = new AudioTrack(
                    new AudioAttributes.Builder()
                            .setUsage(earpiece ? AudioAttributes.USAGE_VOICE_COMMUNICATION : AudioAttributes.USAGE_MEDIA)
                            .setContentType(earpiece ? AudioAttributes.CONTENT_TYPE_SPEECH : AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build(),
                    new AudioFormat.Builder()
                            .setSampleRate(outRate)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    outPcm.length * 2,
                    AudioTrack.MODE_STATIC,
                    AudioManager.AUDIO_SESSION_ID_GENERATE);
            track.write(outPcm, 0, outPcm.length);

            int inRate = 16000;
            int minBuf = AudioRecord.getMinBufferSize(inRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minBuf <= 0) minBuf = 4096;
            rec = new AudioRecord(audioSource, inRate, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf * 2, inRate * 2));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) return null;

            short[] captured = new short[inRate + inRate / 4];
            track.play();
            rec.startRecording();
            int offset = 0;
            long deadline = System.currentTimeMillis() + 1350;
            while (offset < captured.length && System.currentTimeMillis() < deadline) {
                int r = rec.read(captured, offset, Math.min(2048, captured.length - offset));
                if (r > 0) offset += r;
                else break;
            }
            rec.stop();
            if (offset <= 2048) return null;

            int startIdx = Math.min(offset / 4, 3200);
            int winLen = offset - startIdx;
            short[] slice = new short[winLen];
            double sumSq = 0;
            for (int i = 0; i < winLen; i++) {
                slice[i] = captured[startIdx + i];
                sumSq += (double) slice[i] * slice[i];
            }
            double rms = Math.sqrt(sumSq / winLen);
            double db = rms > 1 ? 20.0 * Math.log10(rms) : 0.0;
            double sig = computeGoertzelMagnitude(slice, winLen, inRate, fA)
                    + computeGoertzelMagnitude(slice, winLen, inRate, fB);
            double noise = computeGoertzelMagnitude(slice, winLen, inRate, fA * 1.37)
                    + computeGoertzelMagnitude(slice, winLen, inRate, fB * 1.23) + 1.0;
            double snrDb = 20.0 * Math.log10(sig / noise);
            return new double[]{Math.round(snrDb * 10.0) / 10.0, Math.round(db * 10.0) / 10.0};
        } catch (Exception e) {
            return null;
        } finally {
            try {
                if (rec != null) rec.release();
            } catch (Exception ignored) {
            }
            try {
                if (track != null) {
                    track.stop();
                    track.release();
                }
            } catch (Exception ignored) {
            }
            try {
                audioManager.setStreamVolume(stream, prevVol, 0);
                audioManager.setSpeakerphoneOn(prevSpeaker);
                audioManager.setMode(prevMode);
            } catch (Exception ignored) {
            }
        }
    }

    /** Earpiece heard by the top mic (CAMCORDER source on Samsung) and loudspeaker heard by the top mic. */
    private void runAutoEarpieceTopMicStage() {
        double[] top = playAndMeasureTone(false, MediaRecorder.AudioSource.CAMCORDER, 1200.0, 2400.0);
        if (top != null) {
            topMicToneSnrDb = top[0];
            topMicAutoPassed = top[0] >= 5.5 && top[1] >= 40.0;
        }
        double[] ear = playAndMeasureTone(true, MediaRecorder.AudioSource.CAMCORDER, 900.0, 1800.0);
        if (ear == null || ear[0] < 6.0) {
            // second chance with the main microphone (some models route CAMCORDER oddly in call mode)
            double[] ear2 = playAndMeasureTone(true, MediaRecorder.AudioSource.MIC, 900.0, 1800.0);
            if (ear2 != null && (ear == null || ear2[0] > ear[0])) ear = ear2;
        }
        if (ear != null) {
            earpieceToneSnrDb = ear[0];
            earpieceAutoPassed = ear[0] >= 6.0;
            if (Boolean.TRUE.equals(earpieceAutoPassed)) earpiecePlayed = true;
        }
    }

    /**
     * Faz 3 (TASK-014): 48 kHz 1 kHz pure sine + AudioSource.UNPROCESSED THD% (2nd-5th harmonics),
     * L/R stereo balance sweep, and per-microphone targeting via AudioDeviceInfo.
     */
    private void runAutoSpeakerThdAndStereoStage() {
        if (audioManager == null) return;
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        int prevMode = audioManager.getMode();
        boolean prevSpeaker = audioManager.isSpeakerphoneOn();
        int prevVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
        try {
            audioManager.setMode(AudioManager.MODE_NORMAL);
            audioManager.setSpeakerphoneOn(true);
            int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxVol * 3) / 4), 0);

            // 1. 48 kHz 1 kHz pure sine THD% with AudioSource.UNPROCESSED (fallback VOICE_RECOGNITION / MIC)
            short[] thdSlice = playSingleSineAndRecord(48000, 1000.0, 1.0f, 1.0f, null, true);
            if (thdSlice != null && thdSlice.length >= 4096) {
                double a1 = computeGoertzelMagnitude(thdSlice, thdSlice.length, 48000, 1000.0);
                double a2 = computeGoertzelMagnitude(thdSlice, thdSlice.length, 48000, 2000.0);
                double a3 = computeGoertzelMagnitude(thdSlice, thdSlice.length, 48000, 3000.0);
                double a4 = computeGoertzelMagnitude(thdSlice, thdSlice.length, 48000, 4000.0);
                double a5 = computeGoertzelMagnitude(thdSlice, thdSlice.length, 48000, 5000.0);
                if (a1 > 1000.0) {
                    double harmRms = Math.sqrt(a2 * a2 + a3 * a3 + a4 * a4 + a5 * a5);
                    speakerThdPercent = Math.round(((harmRms / a1) * 100.0) * 10.0) / 10.0;
                }
            }

            // 2. Stereo L / R channel balance
            short[] leftSlice = playSingleSineAndRecord(48000, 1000.0, 1.0f, 0.0f, null, false);
            short[] rightSlice = playSingleSineAndRecord(48000, 1000.0, 0.0f, 1.0f, null, false);
            if (leftSlice != null && rightSlice != null && leftSlice.length >= 2048 && rightSlice.length >= 2048) {
                double lMag = computeGoertzelMagnitude(leftSlice, leftSlice.length, 48000, 1000.0);
                double rMag = computeGoertzelMagnitude(rightSlice, rightSlice.length, 48000, 1000.0);
                stereoLeftDb = Math.round((20.0 * Math.log10(Math.max(1.0, lMag / leftSlice.length))) * 10.0) / 10.0;
                stereoRightDb = Math.round((20.0 * Math.log10(Math.max(1.0, rMag / rightSlice.length))) * 10.0) / 10.0;
                stereoBalanceDiffDb = Math.round(Math.abs(stereoLeftDb - stereoRightDb) * 10.0) / 10.0;
            }

            // 3. Multi-microphone targeting via AudioManager.getDevices(GET_DEVICES_INPUTS)
            AudioDeviceInfo[] inputs = audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS);
            List<AudioDeviceInfo> builtinMics = new ArrayList<>();
            if (inputs != null) {
                for (AudioDeviceInfo dev : inputs) {
                    if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_MIC) {
                        builtinMics.add(dev);
                    }
                }
            }
            builtinMicTotalCount = builtinMics.size();
            builtinMicPassedCount = 0;
            StringBuilder micSb = new StringBuilder();
            for (int idx = 0; idx < Math.min(builtinMics.size(), 4); idx++) {
                AudioDeviceInfo mic = builtinMics.get(idx);
                short[] mSlice = playSingleSineAndRecord(16000, 1000.0, 1.0f, 1.0f, mic, false);
                boolean ok = false;
                if (mSlice != null && mSlice.length >= 1024) {
                    double sig = computeGoertzelMagnitude(mSlice, mSlice.length, 16000, 1000.0);
                    double noi = computeGoertzelMagnitude(mSlice, mSlice.length, 16000, 1450.0) + 1.0;
                    double snr = 20.0 * Math.log10(sig / noi);
                    ok = snr >= 5.0;
                }
                if (ok) builtinMicPassedCount++;
                String addr = mic.getAddress() != null && !mic.getAddress().isEmpty()
                        ? mic.getAddress()
                        : ("Mic" + (idx + 1));
                if (micSb.length() > 0) micSb.append(", ");
                micSb.append(addr).append(ok ? ":OK" : ":Zayıf");
            }
            builtinMicSummary = micSb.toString();
        } catch (Throwable ignored) {
        } finally {
            try {
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, prevVol, 0);
                audioManager.setSpeakerphoneOn(prevSpeaker);
                audioManager.setMode(prevMode);
            } catch (Throwable ignored) {
            }
        }
    }

    private short[] playSingleSineAndRecord(int rate, double freqHz, float leftGain, float rightGain,
                                            AudioDeviceInfo preferredMic, boolean preferUnprocessed) {
        AudioTrack track = null;
        AudioRecord rec = null;
        try {
            int outMs = 850;
            int outSamples = (rate * outMs) / 1000;
            short[] stereoPcm = new short[outSamples * 2];
            for (int i = 0; i < outSamples; i++) {
                short v = (short) (Math.sin(2.0 * Math.PI * i * freqHz / rate) * 24000.0);
                stereoPcm[i * 2] = (short) (v * leftGain);
                stereoPcm[i * 2 + 1] = (short) (v * rightGain);
            }
            track = new AudioTrack(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build(),
                    new AudioFormat.Builder()
                            .setSampleRate(rate)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                            .build(),
                    stereoPcm.length * 2,
                    AudioTrack.MODE_STATIC,
                    AudioManager.AUDIO_SESSION_ID_GENERATE);
            track.write(stereoPcm, 0, stereoPcm.length);
            track.setStereoVolume(leftGain, rightGain);

            int minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minBuf <= 0) minBuf = 4096;
            int[] sources = preferUnprocessed
                    ? new int[]{MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC}
                    : new int[]{MediaRecorder.AudioSource.MIC};
            for (int src : sources) {
                try {
                    AudioRecord cand = new AudioRecord(src, rate, AudioFormat.CHANNEL_IN_MONO,
                            AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf * 2, rate));
                    if (cand.getState() == AudioRecord.STATE_INITIALIZED) {
                        rec = cand;
                        break;
                    }
                    cand.release();
                } catch (Throwable ignored) {
                }
            }
            if (rec == null) return null;
            if (preferredMic != null) {
                rec.setPreferredDevice(preferredMic);
            }

            short[] captured = new short[(rate * 750) / 1000];
            track.play();
            rec.startRecording();
            int offset = 0;
            long deadline = System.currentTimeMillis() + 850;
            while (offset < captured.length && System.currentTimeMillis() < deadline) {
                int r = rec.read(captured, offset, Math.min(2048, captured.length - offset));
                if (r > 0) offset += r;
                else break;
            }
            rec.stop();
            int startIdx = Math.min(offset / 4, rate / 5);
            int winLen = offset - startIdx;
            if (winLen <= 1024) return null;
            short[] slice = new short[winLen];
            System.arraycopy(captured, startIdx, slice, 0, winLen);
            return slice;
        } catch (Throwable ignored) {
            return null;
        } finally {
            try {
                if (rec != null) rec.release();
            } catch (Throwable ignored) {
            }
            try {
                if (track != null) {
                    track.stop();
                    track.release();
                }
            } catch (Throwable ignored) {
            }
        }
    }

    /**
     * Faz 3 (TASK-012): Measures battery current delta between full-black and full-white at 100% brightness
     * while unplugged (on battery) to distinguish true AMOLED from aftermarket Incell/LCD panels.
     */
    private void runOledCurrentProbeOnBattery() {
        oledCurrentMeasured = false;
        oledBlackCurrentMa = 0;
        oledWhiteCurrentMa = 0;
        oledDeltaCurrentMa = 0;
        if (!Boolean.TRUE.equals(stressOnBattery)) return;
        final View overlay = new View(this);
        try {
            mainHandler.post(() -> {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.screenBrightness = 1.0f;
                getWindow().setAttributes(lp);
                overlay.setBackgroundColor(Color.BLACK);
                rootContainer.addView(overlay, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            });
            Thread.sleep(1000);
            int blackSum = 0, blackCnt = 0;
            for (int i = 0; i < 6; i++) {
                int c = Math.abs(readBatterySnapshot()[4]);
                if (c > 0) {
                    blackSum += c;
                    blackCnt++;
                }
                Thread.sleep(500);
            }
            mainHandler.post(() -> overlay.setBackgroundColor(Color.WHITE));
            Thread.sleep(1000);
            int whiteSum = 0, whiteCnt = 0;
            for (int i = 0; i < 6; i++) {
                int c = Math.abs(readBatterySnapshot()[4]);
                if (c > 0) {
                    whiteSum += c;
                    whiteCnt++;
                }
                Thread.sleep(500);
            }
            if (blackCnt > 0 && whiteCnt > 0) {
                oledBlackCurrentMa = Math.round(blackSum / (float) blackCnt);
                oledWhiteCurrentMa = Math.round(whiteSum / (float) whiteCnt);
                oledDeltaCurrentMa = oledWhiteCurrentMa - oledBlackCurrentMa;
                oledCurrentMeasured = true;
            }
        } catch (Throwable ignored) {
        } finally {
            mainHandler.post(() -> {
                try {
                    rootContainer.removeView(overlay);
                } catch (Throwable ignored) {
                }
            });
        }
    }

    /** Turns the rear torch on and waits for the camera service to confirm it really switched on. */
    private void runAutoTorchVerifyStage() {
        if (cameraManager == null || rearTorchCameraId == null) {
            torchAutoVerified = null;
            return;
        }
        final String id = rearTorchCameraId;
        final CountDownLatch on = new CountDownLatch(1);
        CameraManager.TorchCallback cb = new CameraManager.TorchCallback() {
            @Override
            public void onTorchModeChanged(String cameraId, boolean enabled) {
                if (id.equals(cameraId) && enabled) on.countDown();
            }
        };
        try {
            cameraManager.registerTorchCallback(cb, mainHandler);
            cameraManager.setTorchMode(id, true);
            torchTested = true;
            torchAutoVerified = on.await(2000, TimeUnit.MILLISECONDS);
            Thread.sleep(500);
        } catch (Exception e) {
            torchAutoVerified = false;
        } finally {
            try {
                cameraManager.setTorchMode(id, false);
            } catch (Exception ignored) {
            }
            try {
                cameraManager.unregisterTorchCallback(cb);
            } catch (Exception ignored) {
            }
        }
    }

    private interface Condition {
        boolean met();
    }

    /** Shows a prompt with a countdown and a short vibration; returns as soon as the phone detects it. */
    private boolean waitForGuidedAction(Condition cond, int seconds, int progress, String promptFormat)
            throws InterruptedException {
        if (cond.met()) return true;
        try {
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createOneShot(120, 200));
            }
        } catch (Exception ignored) {
        }
        int t = seconds * 4;
        int pausedTicks = 0;
        while (t > 0) {
            if (cond.met()) {
                updateStressProgress(progress, "✓ Algılandı");
                Thread.sleep(500);
                return true;
            }
            if (!running) {
                // another screen (e.g. Samsung's USB dialog) is on top: the user cannot see the
                // prompt, so the countdown waits (at most 60 s) instead of silently timing out
                if (++pausedTicks > 240) break;
                Thread.sleep(250);
                continue;
            }
            if (t % 4 == 0) updateStressProgress(progress, String.format(Locale.US, promptFormat, t / 4));
            Thread.sleep(250);
            t--;
        }
        return cond.met();
    }

    /**
     * Stage 7: instead of "Sağlam / Kusurlu" buttons the phone asks for one action at a time and
     * detects it with its own sensors. A timeout leaves the item for a manual check (never "faulty").
     */
    private void runGuidedInteractiveStage() throws InterruptedException {
        waitForGuidedAction(() -> volumeUpPressed, 12, 67,
                "6/7 • Yan taraftaki SES AÇMA (+) tuşuna bir kez basın (%d sn)");
        waitForGuidedAction(() -> volumeDownPressed, 12, 67,
                "6/7 • Şimdi SES KISMA (−) tuşuna bir kez basın (%d sn)");
        if (volumeUpPressed && volumeDownPressed && Boolean.TRUE.equals(vibrationAutoVerified)
                && keysVibVerdict == null) {
            keysVibVerdict = true;
        }
        if (hasProximity) {
            waitForGuidedAction(() -> proximityPassed, 12, 68,
                    "6/7 • Elinizi ekranın ÜST kısmına (ön kameraya) yaklaştırın, 1 sn sonra çekin (%d sn)");
        }
        if (hasLight) {
            waitForGuidedAction(() -> lightPassed, 10, 68,
                    "6/7 • Ekranın üst kısmını avucunuzla tamamen KAPATIN, sonra açın (%d sn)");
        }
        if (hasGyro) {
            waitForGuidedAction(() -> gyroPassed, 10, 69,
                    "6/7 • Telefonu elinize alıp hafifçe sağa-sola ÇEVİRİN (%d sn)");
        }
        if (hasBarometer && !barometerSealAutoPassed) {
            mainHandler.post(this::resetBarometerBaseline);
            Thread.sleep(500);
            waitForGuidedAction(() -> barometerSealAutoPassed, 12, 69,
                    "6/7 • Ekranı ve arka kapağı iki parmakla 2-3 sn hafifçe SIKIN (%d sn)");
        }
        guidedStageDone = true;
    }

    private static String okMark(Boolean ok) {
        if (ok == null) return "—";
        return ok ? "✅" : "⚠️";
    }

    private static String integrityLabel(Boolean ok) {
        if (ok == null) return "Ölçülemedi";
        return ok ? "Sağlam" : "HATA!";
    }

    /**
     * Only a real bit mismatch marks RAM as faulty. Allocation failures (low free memory)
     * leave the result as null ("Ölçülemedi") instead of a false hardware-failure alarm.
     */
    private void runAutoRamStressStage() {
        int[] buf;
        final int intsLen = 4 * 1024 * 1024; // 16 MB
        try {
            buf = new int[intsLen];
        } catch (OutOfMemoryError oom) {
            ramIntegrityOk = null;
            ramBandwidthMbps = 0;
            return;
        }
        long t0 = System.nanoTime();
        boolean ok = true;
        int[] patterns = {0xAA55AA55, 0x55AA55AA, 0x0F0F0F0F, 0xF0F0F0F0};
        for (int round = 0; round < 6 && ok; round++) {
            int pat = patterns[round % patterns.length];
            for (int i = 0; i < intsLen; i++) {
                buf[i] = pat ^ (i * 31);
            }
            for (int i = 0; i < intsLen; i++) {
                if (buf[i] != (pat ^ (i * 31))) {
                    ok = false;
                    break;
                }
            }
        }
        double sec = Math.max(0.01, (System.nanoTime() - t0) / 1_000_000_000.0);
        double totalMb = 6.0 * 16.0 * 2.0;
        ramIntegrityOk = ok;
        ramBandwidthMbps = totalMb / sec;
    }

    /**
     * Only a real read-back mismatch marks storage as faulty. A full disk or I/O exception
     * leaves the result as null ("Ölçülemedi") so second-hand phones with full storage are
     * never reported as having a broken UFS chip.
     */
    private void runAutoStorageBenchStage() {
        File cacheDir = getCacheDir();
        File benchFile = new File(cacheDir, "samcheck_ufs_bench.bin");
        final int chunkSize = 1024 * 1024; // 1 MB
        final int chunks = 32; // 32 MB
        if (cacheDir.getUsableSpace() < 128L * 1024 * 1024) {
            storageIntegrityOk = null;
            storageWriteMbps = 0;
            storageReadMbps = 0;
            return;
        }
        byte[] chunk = new byte[chunkSize];
        for (int i = 0; i < chunkSize; i++) {
            chunk[i] = (byte) ((i * 131 + 17) & 0xFF);
        }
        try {
            long wStart = System.nanoTime();
            try (FileOutputStream fos = new FileOutputStream(benchFile)) {
                for (int c = 0; c < chunks; c++) {
                    chunk[0] = (byte) (c & 0xFF);
                    fos.write(chunk);
                }
                fos.flush();
                fos.getFD().sync();
            }
            double wSec = Math.max(0.01, (System.nanoTime() - wStart) / 1_000_000_000.0);
            storageWriteMbps = chunks / wSec;

            byte[] readBuf = new byte[chunkSize];
            boolean ok = true;
            long rStart = System.nanoTime();
            try (FileInputStream fis = new FileInputStream(benchFile)) {
                for (int c = 0; c < chunks && ok; c++) {
                    int totalRead = 0;
                    while (totalRead < chunkSize) {
                        int n = fis.read(readBuf, totalRead, chunkSize - totalRead);
                        if (n <= 0) break;
                        totalRead += n;
                    }
                    if (totalRead != chunkSize || (readBuf[0] & 0xFF) != (c & 0xFF)) {
                        ok = false;
                        break;
                    }
                    for (int i = 1; i < chunkSize; i++) {
                        if (readBuf[i] != chunk[i]) {
                            ok = false;
                            break;
                        }
                    }
                }
            }
            double rSec = Math.max(0.01, (System.nanoTime() - rStart) / 1_000_000_000.0);
            storageReadMbps = chunks / rSec;
            storageIntegrityOk = ok;

            // Faz 3 (TASK-015): 4 KB random fsync UFS wear speed check (128 x 4 KB)
            File randFile = new File(cacheDir, "samcheck_ufs_4k.bin");
            try (RandomAccessFile raf = new RandomAccessFile(randFile, "rw")) {
                byte[] blk = new byte[4096];
                for (int i = 0; i < blk.length; i++) blk[i] = (byte) ((i * 73 + 11) & 0xFF);
                raf.setLength(1024L * 1024L); // 1 MB workspace
                final int ops = 128;
                long t4k = System.nanoTime();
                for (int op = 0; op < ops; op++) {
                    long pos = ((long) ((op * 7919) % 256)) * 4096L;
                    raf.seek(pos);
                    blk[0] = (byte) (op & 0xFF);
                    raf.write(blk);
                    raf.getFD().sync();
                }
                double sec4k = Math.max(0.01, (System.nanoTime() - t4k) / 1_000_000_000.0);
                storageRand4kIops = Math.round((ops / sec4k) * 10.0) / 10.0;
                storageRand4kMbps = Math.round(((ops * 4096.0 / (1024.0 * 1024.0)) / sec4k) * 100.0) / 100.0;
            } catch (Throwable ignored) {
            } finally {
                if (randFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    randFile.delete();
                }
            }
        } catch (Exception ioError) {
            // Disk full / permission / transient I/O error: not proof of a broken chip
            storageIntegrityOk = null;
        } finally {
            if (benchFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                benchFile.delete();
            }
        }
    }

    private void runAutoFullStressSuite() {
        if (autoStressRunning) return;
        autoStressRunning = true;
        autoStressCompleted = false;
        autoStressProgress = 2;
        autoStressStage = "Başlatılıyor: Donanım ve batarya taban ölçümü...";
        refreshDashboardLabels();
        scheduleTelemetrySync(true);

        stressPool.execute(() -> {
            float prevScreenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            try {
                // 1. Live Camera2 hardware open probe
                updateStressProgress(10, "1/7 • Kamera modülleri (Camera2) canlı açılıyor...");
                runAutoCameraLiveOpenStage();

                // 2. Vibration <-> Accelerometer cross-verification
                updateStressProgress(24, "2/7 • Titreşim motoru ivmeölçerle doğrulanıyor...");
                runAutoVibrationAccelStage();

                // 3. Acoustic Speaker <-> Mic Goertzel Loopback
                updateStressProgress(38, "3/7 • Hoparlör ↔ Mikrofon akustik döngü (1k+2k Hz)...");
                runAutoAcousticLoopbackStage();

                // 3b. Top earpiece -> top mic, loudspeaker -> top mic, speaker THD%/stereo/multi-mic & rear torch
                updateStressProgress(44, "3/7 • Üst ahize, stereo hoparlör cızırtısı (THD), mikrofonlar ve fener kontrol ediliyor...");
                runAutoEarpieceTopMicStage();
                runAutoSpeakerThdAndStereoStage();
                runAutoTorchVerifyStage();

                // 4. 16 MB RAM bit integrity & bandwidth
                updateStressProgress(52, "4/7 • 16 MB RAM bellek hızı ve bit bütünlüğü testi...");
                runAutoRamStressStage();

                // 5. 32 MB UFS/eMMC NAND write/read & integrity
                updateStressProgress(66, "5/7 • 32 MB Depolama (UFS/NAND) hız ve bütünlük testi...");
                runAutoStorageBenchStage();

                // 6. Guided checks (cable still plugged in: the USB dialog Samsung shows on re-plug
                //    can not cover the prompts): the phone asks for one action and detects it itself
                runGuidedInteractiveStage();

                // 7. 10-second Max Load CPU + 100% Brightness + Torch + Voltage Sag
                // While on USB the charger props the voltage up and hides a weak battery:
                // ask the user to unplug for up to 30 s (results are kept and sync after re-plug).
                int[] plugSnap = readBatterySnapshot();
                if (plugSnap[3] == 1) {
                    for (int w = 30; w > 0 && readBatterySnapshot()[3] == 1; w--) {
                        updateStressProgress(70, String.format(Locale.US,
                                "7/7 • ADIM 1: USB kablosunu ŞİMDİ ÇIKARIN (%d sn). Telefon \"TAKIN\" diyene kadar çıkarılmış bırakın (yaklaşık 20 sn). Çıkarmazsanız test şarjdayken yapılır.", w));
                        Thread.sleep(1000);
                    }
                }
                stressOnBattery = readBatterySnapshot()[3] == 0;
                if (Boolean.TRUE.equals(stressOnBattery)) {
                    updateStressProgress(71, "7/7 • Ekran OLED/LCD akım farkı ölçülüyor (siyah ↔ beyaz)...");
                    runOledCurrentProbeOnBattery();
                }
                stressPeakDrawMa = 0;
                stressVoltDistinct = 0;
                int[] baseSnap = readBatterySnapshot();
                int lastVolt = baseSnap[0];
                stressStartVoltMv = baseSnap[0];
                stressMinVoltMv = baseSnap[0];
                stressStartTempC = baseSnap[1] / 10f;
                stressPeakTempC = stressStartTempC;
                int startLevel = baseSnap[2];

                mainHandler.post(() -> {
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = 1.0f;
                    getWindow().setAttributes(lp);
                    setTorch(true);
                });

                final int threadsCount = Math.max(2, cpuCores);
                final AtomicBoolean keepBurning = new AtomicBoolean(true);
                final AtomicLong totalOps = new AtomicLong(0);
                List<Thread> burners = new ArrayList<>();
                for (int t = 0; t < threadsCount; t++) {
                    final int seed = t + 1;
                    Thread bt = new Thread(() -> {
                        double x = 1.00013 * seed;
                        long localOps = 0;
                        while (keepBurning.get()) {
                            for (int k = 0; k < 4000; k++) {
                                x = Math.sin(x) * Math.cos(x) + Math.sqrt(Math.abs(x) + 1.0);
                                if (x > 10000.0) x = 1.00013;
                            }
                            localOps += 4;
                            if (localOps >= 32) {
                                totalOps.addAndGet(localOps);
                                localOps = 0;
                            }
                        }
                        if (localOps > 0) totalOps.addAndGet(localOps);
                    });
                    bt.start();
                    burners.add(bt);
                }

                // Samsung refreshes the voltage the app can see only every ~10 s, so on battery the
                // load runs 20 s to catch at least one fresh reading under load.
                final int loadSecs = Boolean.TRUE.equals(stressOnBattery) ? 20 : 10;
                java.util.Arrays.fill(stressCurrentSamples, 0);
                long[] perSecOps = new long[loadSecs];
                long prevOps = 0;
                for (int sec = 0; sec < loadSecs; sec++) {
                    Thread.sleep(1000);
                    long curOps = totalOps.get();
                    perSecOps[sec] = Math.max(0, curOps - prevOps);
                    prevOps = curOps;

                    int[] snap = readBatterySnapshot();
                    if (snap[0] > 0 && (stressMinVoltMv == 0 || snap[0] < stressMinVoltMv)) {
                        stressMinVoltMv = snap[0];
                    }
                    float tC = snap[1] / 10f;
                    if (tC > stressPeakTempC) stressPeakTempC = tC;
                    if (snap[4] < 0 && -snap[4] > stressPeakDrawMa) stressPeakDrawMa = -snap[4];
                    stressCurrentSamples[sec] = snap[4];
                    if (snap[0] != lastVolt) {
                        stressVoltDistinct++;
                        lastVolt = snap[0];
                    }

                    stressVoltSagMv = Math.max(0, stressStartVoltMv - stressMinVoltMv);
                    stressTempDeltaC = Math.max(0f, stressPeakTempC - stressStartTempC);
                    updateStressProgress(72 + ((sec + 1) * 20) / loadSecs,
                            Boolean.TRUE.equals(stressOnBattery)
                                    ? String.format(Locale.US,
                                    "7/7 • ADIM 2: Kablo ÇIKARILMIŞ kalsın — pil yük altında ölçülüyor, %d sn kaldı (Δ%d mV, %.1f °C)",
                                    loadSecs - sec - 1, stressVoltSagMv, stressPeakTempC)
                                    : String.format(Locale.US,
                                    "7/7 • Tam Yük CPU + Flaş + Ekran (%d/%d sn) — Δ%d mV, %.1f °C",
                                    sec + 1, loadSecs, stressVoltSagMv, stressPeakTempC));
                }
                keepBurning.set(false);
                for (Thread bt : burners) {
                    try {
                        bt.join(400);
                    } catch (InterruptedException ignored) {
                    }
                }

                long first3 = perSecOps[0] + perSecOps[1] + perSecOps[2];
                long last3 = perSecOps[loadSecs - 3] + perSecOps[loadSecs - 2] + perSecOps[loadSecs - 1];
                if (first3 > 0 && last3 < first3) {
                    cpuThrottlePercent = (int) Math.min(99, Math.round(((first3 - last3) * 100.0) / first3));
                } else {
                    cpuThrottlePercent = 0;
                }
                cpuStressScore = totalOps.get();

                int[] endSnap = readBatterySnapshot();
                if (endSnap[0] > 0 && (stressMinVoltMv == 0 || endSnap[0] < stressMinVoltMv)) {
                    stressMinVoltMv = endSnap[0];
                }
                stressVoltSagMv = Math.max(0, stressStartVoltMv - stressMinVoltMv);
                stressTempDeltaC = Math.max(0f, stressPeakTempC - stressStartTempC);
                stressBatteryDropPct = Math.max(0, startLevel - endSnap[2]);
                if (Boolean.TRUE.equals(stressOnBattery)) {
                    // ADIM 3: clear "plug it back in" moment, with a vibration so it is noticed
                    // even when the user is looking at the PC. Waits up to 60 s for the cable.
                    try {
                        if (vibrator != null) {
                            vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0, 300, 200, 300}, -1));
                        }
                    } catch (Exception ignored) {
                    }
                    boolean replugged = false;
                    for (int w = 60; w > 0; w--) {
                        if (readBatterySnapshot()[3] == 1) {
                            replugged = true;
                            break;
                        }
                        updateStressProgress(98, String.format(Locale.US,
                                "7/7 • ADIM 3: Ölçüm bitti — USB kablosunu ŞİMDİ TEKRAR TAKIN (%d sn)", w));
                        Thread.sleep(1000);
                    }
                    updateStressProgress(99, replugged
                            ? "Kablo takıldı ✓ — sonuçlar bilgisayara aktarılıyor..."
                            : "Kablo takılmadı — kabloyu taktığınızda sonuçlar bilgisayara otomatik aktarılacak.");
                    if (replugged) Thread.sleep(1500);
                }

            } catch (Exception ignored) {
            } finally {
                mainHandler.post(() -> {
                    setTorch(false);
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = prevScreenBrightness;
                    getWindow().setAttributes(lp);
                });
                autoStressRunning = false;
                autoStressCompleted = true;
                autoStressProgress = 100;
                autoStressStage = "Otomatik Tam Tarama & Stres Testi Tamamlandı";
                mainHandler.post(this::refreshDashboardLabels);
                scheduleTelemetrySync(true);
            }
        });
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

            // v3.0 Deep Hardware Forensics
            json.put("socModel", socModel);
            json.put("gpuRenderer", gpuRenderer);
            json.put("cpuCores", cpuCores);
            json.put("cpuMaxMhz", cpuMaxMhz);
            json.put("totalRamMb", totalRamMb);
            json.put("availRamMb", availRamMb);
            json.put("supportedDisplayModes", supportedDisplayModes);
            json.put("maxSupportedModeHz", maxSupportedModeHz);
            json.put("hdrMaxNits", Math.round(hdrMaxNits));
            json.put("hdrMinNits", Math.round(hdrMinNits * 100.0) / 100.0);
            json.put("cameraDetailsSummary", cameraDetailsSummary);
            json.put("totalSensorsApk", totalSensorsApk);
            json.put("hasNfc", hasNfc);
            json.put("nfcEnabled", nfcEnabled);
            json.put("hasWifi5Ghz", hasWifi5Ghz);
            json.put("hasWifi6Ghz", hasWifi6Ghz);
            json.put("wifiLinkMbps", wifiLinkMbps);
            json.put("wifiRssiDbm", wifiRssiDbm);
            json.put("hasBluetooth", hasBluetooth);
            json.put("hasBle5Phy", hasBle5Phy);
            json.put("hasGps", hasGps);
            json.put("biometricHwStatus", biometricHwStatus);

            // v3.0 Automatic Stress & Self-Test Telemetry
            json.put("autoStressRunning", autoStressRunning);
            json.put("autoStressProgress", autoStressProgress);
            json.put("autoStressStage", autoStressStage);
            json.put("autoStressCompleted", autoStressCompleted);
            json.put("cpuStressScore", cpuStressScore);
            json.put("cpuThrottlePercent", cpuThrottlePercent);
            json.put("stressStartTempC", Math.round(stressStartTempC * 10.0) / 10.0);
            json.put("stressPeakTempC", Math.round(stressPeakTempC * 10.0) / 10.0);
            json.put("stressTempDeltaC", Math.round(stressTempDeltaC * 10.0) / 10.0);
            json.put("stressStartVoltMv", stressStartVoltMv);
            json.put("stressMinVoltMv", stressMinVoltMv);
            json.put("stressVoltSagMv", stressVoltSagMv);
            json.put("stressBatteryDropPct", stressBatteryDropPct);
            json.put("storageWriteMbps", Math.round(storageWriteMbps * 10.0) / 10.0);
            json.put("storageReadMbps", Math.round(storageReadMbps * 10.0) / 10.0);
            if (storageIntegrityOk != null) json.put("storageIntegrityOk", storageIntegrityOk.booleanValue());
            json.put("ramBandwidthMbps", Math.round(ramBandwidthMbps * 10.0) / 10.0);
            if (ramIntegrityOk != null) json.put("ramIntegrityOk", ramIntegrityOk.booleanValue());
            if (acousticLoopbackPassed != null) json.put("acousticLoopbackPassed", acousticLoopbackPassed.booleanValue());
            json.put("acousticToneSnrDb", Math.round(acousticToneSnrDb * 10.0) / 10.0);
            if (vibrationAutoVerified != null) json.put("vibrationAutoVerified", vibrationAutoVerified.booleanValue());
            json.put("vibrationAccelPeak", Math.round(vibrationAccelPeak * 100.0) / 100.0);
            if (cameraLiveOpenPassed != null) json.put("cameraLiveOpenPassed", cameraLiveOpenPassed.booleanValue());
            json.put("cameraLiveOpenedCount", cameraLiveOpenedCount);
            if (!cameraLiveError.isEmpty()) json.put("cameraLiveError", cameraLiveError);
            if (stressOnBattery != null) json.put("stressOnBattery", stressOnBattery.booleanValue());
            json.put("stressPeakDrawMa", stressPeakDrawMa);
            if (earpieceAutoPassed != null) json.put("earpieceAutoPassed", earpieceAutoPassed.booleanValue());
            json.put("earpieceToneSnrDb", earpieceToneSnrDb);
            if (topMicAutoPassed != null) json.put("topMicAutoPassed", topMicAutoPassed.booleanValue());
            json.put("topMicToneSnrDb", topMicToneSnrDb);
            if (torchAutoVerified != null) json.put("torchAutoVerified", torchAutoVerified.booleanValue());
            json.put("guidedStageDone", guidedStageDone);
            if (!stressVoltSource.isEmpty()) json.put("stressVoltSource", stressVoltSource);
            json.put("stressVoltChanges", stressVoltDistinct);
            JSONArray cur = new JSONArray();
            for (int v : stressCurrentSamples) cur.put(v);
            json.put("stressCurrentSamples", cur);
            if (attestationChain != null) json.put("attestationChain", attestationChain);
            if (!attestationChallengeHex.isEmpty()) json.put("attestationChallenge", attestationChallengeHex);
            if (!attestationError.isEmpty()) json.put("attestationError", attestationError);

            // v3.5.0 Widevine DRM, User CA Certificates & Wireless Ghost-Touch Verification
            if (!widevineLevel.isEmpty()) json.put("widevineLevel", widevineLevel);
            if (!widevineSystemId.isEmpty()) json.put("widevineSystemId", widevineSystemId);
            json.put("userCaCertCount", userCaCertCount);
            if (!userCaCertSubjects.isEmpty()) {
                JSONArray caArr = new JSONArray();
                for (String s : userCaCertSubjects) caArr.put(s);
                json.put("userCaCertSubjects", caArr);
            }
            if (wirelessGhostTouchVerified != null) {
                json.put("wirelessGhostTouchVerified", wirelessGhostTouchVerified.booleanValue());
            }
            json.put("wirelessGhostTouchEvents", wirelessGhostTouchEvents);

            // v3.6.0 (Faz 3) Deep Hardware Measurements
            json.put("oledCurrentMeasured", oledCurrentMeasured);
            if (oledCurrentMeasured) {
                json.put("oledBlackCurrentMa", oledBlackCurrentMa);
                json.put("oledWhiteCurrentMa", oledWhiteCurrentMa);
                json.put("oledDeltaCurrentMa", oledDeltaCurrentMa);
            }
            json.put("choreographerPeakHz", choreographerPeakHz);
            json.put("displayRefreshSettingHz", Math.round(displayRefreshSettingHz));
            json.put("physicalCameraTotalCount", physicalCameraTotalCount);
            json.put("physicalCameraOpenedCount", physicalCameraOpenedCount);
            json.put("physicalCameraAfSupportedCount", physicalCameraAfSupportedCount);
            json.put("physicalCameraAfPassedCount", physicalCameraAfPassedCount);
            if (!physicalCameraReport.isEmpty()) json.put("physicalCameraReport", physicalCameraReport);
            if (!physicalCameraFailedIds.isEmpty()) json.put("physicalCameraFailedIds", physicalCameraFailedIds);
            json.put("frontCameraCount", frontCameraCount);
            if (speakerThdPercent >= 0) json.put("speakerThdPercent", speakerThdPercent);
            if (stereoBalanceDiffDb >= 0) {
                json.put("stereoLeftDb", stereoLeftDb);
                json.put("stereoRightDb", stereoRightDb);
                json.put("stereoBalanceDiffDb", stereoBalanceDiffDb);
            }
            json.put("builtinMicTotalCount", builtinMicTotalCount);
            json.put("builtinMicPassedCount", builtinMicPassedCount);
            if (!builtinMicSummary.isEmpty()) json.put("builtinMicSummary", builtinMicSummary);
            json.put("gnssPermissionGranted", gnssPermissionGranted);
            json.put("gnssVisibleSatellites", gnssVisibleSatellites);
            json.put("gnssUsedSatellites", gnssUsedSatellites);
            json.put("gnssMaxCn0DbHz", Math.round(gnssMaxCn0DbHz * 10.0) / 10.0);
            json.put("gnssAvgCn0DbHz", gnssAvgCn0DbHz);
            json.put("nfcTagDetected", nfcTagDetected);
            if (!nfcTagUidHex.isEmpty()) json.put("nfcTagUidHex", nfcTagUidHex);
            json.put("hasMagnetometer", hasMagnetometer);
            if (magneticFieldUt >= 0) json.put("magneticFieldUt", magneticFieldUt);
            json.put("magnetometerPassed", magnetometerPassed);
            json.put("hasHingeSensor", hasHingeSensor);
            if (hingeAngleDeg >= 0) {
                json.put("hingeAngleDeg", hingeAngleDeg);
                json.put("hingeMinAngleDeg", Math.round(hingeMinAngleDeg * 10.0) / 10.0);
                json.put("hingeMaxAngleDeg", Math.round(hingeMaxAngleDeg * 10.0) / 10.0);
            }
            json.put("displayCount", displayCount);
            json.put("wirelessChargingDetected", wirelessChargingDetected);
            if (storageRand4kIops > 0) {
                json.put("storageRand4kIops", storageRand4kIops);
                json.put("storageRand4kMbps", storageRand4kMbps);
            }
            json.put("simStateCode", simStateCode);
            json.put("simNetworkLocked", simNetworkLocked);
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
                    if (!sessionToken.isEmpty()) {
                        conn.setRequestProperty("X-SamCheck-Token", sessionToken);
                    }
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
                "#000000", "#FFFFFF", "#0D0D0D", "#1A1A1A", "#808080", "#FF0000", "#00FF00", "#0000FF"
        };
        private final float[] stepBrightness = {
                1.0f, 1.0f, 0.20f, 0.22f, 1.0f, 1.0f, 1.0f, 1.0f
        };
        private final String[] titles = {
                "1/8 • SAF SİYAH (%100) — Yan Sanayi LCD Arka Işık Kontrolü",
                "2/8 • SAF BEYAZ (%100) — AMOLED Hayalet / Durum Çubuğu Yanığı",
                "3/8 • %5 KOYU GRİ (%20 Parlaklık) — AMOLED Yeşil Ton & Mura Kontrolü",
                "4/8 • %10 KOYU GRİ (%22 Parlaklık) — Yeşil Çizgi, Bantlanma & Toz İzi",
                "5/8 • %50 ORTA GRİ (%100) — Renk Eşitliği & Gölgelenme Kontrolü",
                "6/8 • SAF KIRMIZI — Ölü / Takılı Piksel Kontrolü",
                "7/8 • SAF YEŞİL — Homojenlik Kontrolü",
                "8/8 • SAF MAVİ — Mavi AMOLED Yıpranma Kontrolü"
        };
        private final String[] hints = {
                "Karanlıkta kenarlardan gri ışık sızıyorsa YAN SANAYİ LCD ekrandır! Orijinal AMOLED zifiri siyah kalır. Sonraki renk için boş alana dokunun.",
                "Özellikle en üstteki saat/pil çubuğunda ve klavye yerinde pembe/sarı iz (hayalet ekran) var mı bakın. Sonraki renk için dokunun.",
                "Düşük parlaklıkta (%20) ekranda belirgin yeşil/pembe bulutlanma veya dikey çizgi izi var mı bakın.",
                "Düşük gride belirgin dalgalanma, yeşil çizgi, leke veya cam altında toz/kabarcık var mı inceleyin.",
                "Tam parlaklık orta gride ekranın bir yarısı daha koyu/sarımsı mı veya yanık gölgesi kalmış mı bakın.",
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
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.screenBrightness = stepBrightness[step];
            getWindow().setAttributes(lp);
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

    /**
     * 10-second On-Battery Contactless Ghost-Touch Verification View (eliminates USB cable grounding noise).
     */
    private class GhostTouchVerifyView extends FrameLayout {
        private final TextView tvTitle;
        private final TextView tvCounter;
        private final TextView tvSub;
        private final Button btnBack;
        private volatile boolean sessionActive = false;
        private volatile boolean listening = false;
        private volatile boolean finished = false;
        private volatile int detectedEvents = 0;

        GhostTouchVerifyView(Context ctx) {
            super(ctx);
            setBackgroundColor(Color.parseColor("#070B12"));

            LinearLayout box = new LinearLayout(ctx);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setGravity(Gravity.CENTER);
            box.setPadding(dp(22), dp(28), dp(22), dp(28));

            tvTitle = new TextView(ctx);
            tvTitle.setTextColor(Color.WHITE);
            tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19f);
            tvTitle.setTypeface(Typeface.DEFAULT_BOLD);
            tvTitle.setGravity(Gravity.CENTER);
            box.addView(tvTitle);

            tvCounter = new TextView(ctx);
            tvCounter.setTextColor(Color.parseColor("#38BDF8"));
            tvCounter.setTextSize(TypedValue.COMPLEX_UNIT_SP, 44f);
            tvCounter.setTypeface(Typeface.DEFAULT_BOLD);
            tvCounter.setGravity(Gravity.CENTER);
            tvCounter.setPadding(0, dp(16), 0, dp(12));
            box.addView(tvCounter);

            tvSub = new TextView(ctx);
            tvSub.setTextColor(Color.parseColor("#CBD5E1"));
            tvSub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
            tvSub.setGravity(Gravity.CENTER);
            tvSub.setPadding(0, 0, 0, dp(24));
            box.addView(tvSub);

            btnBack = styledButton("Panele Dön", "#334155");
            btnBack.setOnClickListener(v -> {
                sessionActive = false;
                listening = false;
                showDashboardMode(card2Touch);
            });
            box.addView(btnBack);

            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.gravity = Gravity.CENTER;
            addView(box, lp);
        }

        void startSession() {
            sessionActive = true;
            listening = false;
            finished = false;
            detectedEvents = 0;
            wirelessGhostTouchVerified = null;
            wirelessGhostTouchEvents = 0;
            btnBack.setVisibility(View.VISIBLE);
            btnBack.setText("İptal / Panele Dön");

            new Thread(() -> {
                try {
                    // Wait up to 30 s for USB cable to be unplugged
                    int waitSec = 30;
                    while (sessionActive && readBatterySnapshot()[3] == 1 && waitSec > 0) {
                        final int w = waitSec;
                        mainHandler.post(() -> {
                            tvTitle.setText("USB Kablosunu ŞİMDİ Çıkarın");
                            tvCounter.setTextColor(Color.parseColor("#F59E0B"));
                            tvCounter.setText(w + " sn");
                            tvSub.setText("Kablo kaynaklı paraziti elemek için telefonu pilden çalıştırıp masaya bırakacağız. Kabloyu çekince 10 sn geri sayım otomatik başlar.");
                        });
                        Thread.sleep(1000);
                        waitSec--;
                    }
                    if (!sessionActive) return;

                    // 1.5 s settle window so placing the phone down doesn't count as ghost touch
                    mainHandler.post(() -> {
                        btnBack.setVisibility(View.INVISIBLE);
                        tvTitle.setText("Telefonu Masaya Bırakın");
                        tvCounter.setTextColor(Color.parseColor("#38BDF8"));
                        tvCounter.setText("Hazır...");
                        tvSub.setText("Ekrana hiç dokunmayın — 10 saniyelik ölçüm başlıyor.");
                    });
                    Thread.sleep(1500);
                    if (!sessionActive) return;

                    detectedEvents = 0;
                    listening = true;
                    for (int s = 10; s > 0 && sessionActive; s--) {
                        final int rem = s;
                        final int evCount = detectedEvents;
                        mainHandler.post(() -> {
                            tvTitle.setText("Ekrana Hiç Dokunmayın");
                            tvCounter.setTextColor(evCount > 0 ? Color.parseColor("#EF4444") : Color.parseColor("#38BDF8"));
                            tvCounter.setText(rem + " sn");
                            tvSub.setText(evCount > 0
                                    ? "Pilde " + evCount + " adet kendiliğinden dokunma algılandı!"
                                    : "Pilde temassız kontrol sürüyor (0 dokunma)...");
                        });
                        Thread.sleep(1000);
                    }
                    listening = false;
                    if (!sessionActive) return;

                    finished = true;
                    wirelessGhostTouchEvents = detectedEvents;
                    wirelessGhostTouchVerified = true;
                    scheduleTelemetrySync(true);

                    try {
                        if (vibrator != null) {
                            vibrator.vibrate(VibrationEffect.createOneShot(250, VibrationEffect.DEFAULT_AMPLITUDE));
                        }
                    } catch (Throwable ignored) {
                    }

                    final boolean clean = (detectedEvents == 0);
                    final int finalEvents = detectedEvents;
                    mainHandler.post(() -> {
                        btnBack.setVisibility(View.VISIBLE);
                        btnBack.setText("Panele Dön");
                        tvTitle.setText(clean ? "Pilde Doğrulama: TEMİZ ✅" : "HAYALET DOKUNMA DOĞRULANDI ❌");
                        tvCounter.setTextColor(clean ? Color.parseColor("#4ADE80") : Color.parseColor("#EF4444"));
                        tvCounter.setText(clean ? "0 Dokunma" : finalEvents + " Dokunma");
                        tvSub.setText(clean
                                ? "USB kablosu çekiliyken 10 saniye boyunca hiç kendiliğinden dokunma olmadı. Önceki uyarı kablo/topraklama parazitinden kaynaklanıyordu.\n\nUSB kablosunu tekrar takın — sonuç bilgisayara aktarılacak."
                                : "USB kablosu çekiliyken bile ekranda " + finalEvents + " adet kendiliğinden dokunma oluştu. Dokunmatik panel arızalı olabilir.\n\nUSB kablosunu tekrar takın — sonuç bilgisayara aktarılacak.");
                    });

                    // Wait up to 45 s for cable re-plug so we push fresh telemetry immediately
                    for (int r = 45; r > 0 && sessionActive; r--) {
                        if (readBatterySnapshot()[3] == 1) {
                            Thread.sleep(1200);
                            scheduleTelemetrySync(true);
                            break;
                        }
                        Thread.sleep(1000);
                    }
                } catch (InterruptedException ignored) {
                }
            }, "SamCheckGhostTouch").start();
        }

        @Override
        public boolean onInterceptTouchEvent(MotionEvent ev) {
            if (listening) {
                int act = ev.getActionMasked();
                if (act == MotionEvent.ACTION_DOWN || act == MotionEvent.ACTION_POINTER_DOWN) {
                    detectedEvents++;
                }
                return true;
            }
            return super.onInterceptTouchEvent(ev);
        }

        @Override
        public boolean onTouchEvent(MotionEvent ev) {
            if (listening) {
                int act = ev.getActionMasked();
                if (act == MotionEvent.ACTION_DOWN || act == MotionEvent.ACTION_POINTER_DOWN) {
                    detectedEvents++;
                }
                return true;
            }
            return super.onTouchEvent(ev);
        }
    }
}
