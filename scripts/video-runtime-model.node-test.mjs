import assert from "node:assert/strict";
import test from "node:test";
import {
  FFmpegUserDataModel,
  OPENH264_LOAD_STATES,
  OpenH264Runtime,
  VIDEO_CAPABILITY_STATES,
  VideoRuntimeModel,
  VideoSettingsNavigation,
  codecFromMimeType,
  detectVideoRuntimeCapabilities,
  filterCodecCatalogByCapabilities,
  migrateLegacyVideoOverrides,
  normalizeFFmpegUserData,
} from "../public/js/video-runtime-model.js";

const CATALOG = {
  encoders: {
    av1: {
      id: "av1",
      preferred: "av1_nvenc",
      coders: {
        av1_nvenc: { name: "av1_nvenc", longName: "NVIDIA AV1" },
        av1_qsv: { name: "av1_qsv", longName: "Intel AV1" },
        software: { name: "software", longName: "Software AV1" },
      },
    },
    h264: {
      id: "h264",
      preferred: "h264_nvenc",
      coders: {
        h264_nvenc: { name: "h264_nvenc", longName: "NVIDIA H264" },
        h264_qsv: { name: "h264_qsv", longName: "Intel H264" },
        openh264: { name: "openh264", longName: "OpenH264" },
      },
    },
    vp9: {
      id: "vp9",
      preferred: "software",
      coders: { software: { name: "software", longName: "Software VP9" } },
    },
    vp8: {
      id: "vp8",
      preferred: "software",
      coders: { software: { name: "software", longName: "Software VP8" } },
    },
  },
  decoders: {
    av1: {
      id: "av1",
      preferred: "av1_cuvid",
      coders: {
        av1_cuvid: { name: "av1_cuvid", longName: "CUDA AV1" },
        av1_qsv: { name: "av1_qsv", longName: "Intel AV1" },
        software: { name: "software", longName: "Software AV1" },
      },
    },
    h264: {
      id: "h264",
      preferred: "h264_cuvid",
      coders: {
        h264_cuvid: { name: "h264_cuvid", longName: "CUDA H264" },
        h264_qsv: { name: "h264_qsv", longName: "Intel H264" },
        openh264: { name: "openh264", longName: "OpenH264" },
      },
    },
    vp9: {
      id: "vp9",
      preferred: "software",
      coders: { software: { name: "software", longName: "Software VP9" } },
    },
    vp8: {
      id: "vp8",
      preferred: "software",
      coders: { software: { name: "software", longName: "Software VP8" } },
    },
  },
};

function capabilities({
  encoderRtp = [],
  decoderRtp = [],
  encoderWebCodecs = [],
  decoderWebCodecs = [],
  status = VIDEO_CAPABILITY_STATES.ready,
} = {}) {
  const directionValues = values => Object.fromEntries(
    ["av1", "h264", "vp9", "vp8"].map(codec => [codec, values.includes(codec)]),
  );
  return {
    status,
    error: "",
    sourceErrors: [],
    encoders: directionValues([...encoderRtp, ...encoderWebCodecs]),
    decoders: directionValues([...decoderRtp, ...decoderWebCodecs]),
    rtpEncoders: directionValues(encoderRtp),
    rtpDecoders: directionValues(decoderRtp),
    webCodecsEncoders: directionValues(encoderWebCodecs),
    webCodecsDecoders: directionValues(decoderWebCodecs),
  };
}

test("legacy video overrides migrate into the native ffmpeg_user_data hierarchy", () => {
  const legacy = {
    version: 1,
    preferred: {
      encoders: { av1: "software", h264: "openh264" },
      decoders: { av1: "software" },
    },
    options: {
      encoders: {
        h264: {
          openh264: {
            profile: "main",
            complexity: 2,
            enabled: true,
          },
        },
      },
      decoders: {
        vp9: {
          software: { threads: 4 },
        },
      },
    },
  };

  assert.deepEqual(migrateLegacyVideoOverrides(legacy), {
    encoders: {
      av1: { preferred: "software" },
      h264: {
        preferred: "openh264",
        coders: {
          openh264: {
            profile: "main",
            complexity: 2,
            enabled: true,
          },
        },
      },
    },
    decoders: {
      av1: { preferred: "software" },
      vp9: {
        coders: {
          software: { threads: 4 },
        },
      },
    },
  });
});

test("native data normalization keeps the exact nested keys and drops invalid values", () => {
  const value = {
    encoders: {
      av1: {
        preferred: "software",
        coders: {
          software: {
            quality: 5,
            enabled: false,
            label: "auto",
            invalidObject: {},
            invalidNull: null,
            invalidInfinity: Infinity,
          },
        },
      },
      unknown: { preferred: "ignored" },
    },
    decoders: {
      h264: {
        preferred: "",
        coders: {},
      },
    },
    supportHw: false,
    version: 99,
  };

  assert.deepEqual(normalizeFFmpegUserData(value), {
    encoders: {
      av1: {
        preferred: "software",
        coders: {
          software: {
            quality: 5,
            enabled: false,
            label: "auto",
          },
        },
      },
    },
    supportHw: false,
  });
});

test("preferred coder changes stay isolated by encoder and decoder direction", () => {
  const model = new FFmpegUserDataModel();
  assert.equal(model.setPreferredCoder("encoders", "h264", "openh264"), true);
  assert.equal(model.setPreferredCoder("decoders", "h264", "h264_qsv"), true);
  assert.equal(model.setPreferredCoder("encoders", "h264", "openh264"), false);

  assert.equal(model.getPreferredCoder("encoders", "h264"), "openh264");
  assert.equal(model.getPreferredCoder("decoders", "h264"), "h264_qsv");
  assert.deepEqual(model.snapshot(), {
    encoders: { h264: { preferred: "openh264" } },
    decoders: { h264: { preferred: "h264_qsv" } },
  });
});

test("coder option isolation and reset preserve unrelated preferred coders", () => {
  const model = new FFmpegUserDataModel({
    encoders: {
      h264: {
        preferred: "openh264",
        coders: {
          openh264: {
            profile: "main",
            complexity: 2,
          },
          h264_qsv: {
            preset: "fast",
          },
        },
      },
    },
  });

  assert.equal(
    model.setCoderOption("encoders", "h264", "openh264", "profile", "high"),
    true,
  );
  assert.equal(
    model.getCoderOption("encoders", "h264", "openh264", "profile"),
    "high",
  );
  assert.equal(
    model.getCoderOption("encoders", "h264", "h264_qsv", "profile"),
    undefined,
  );

  assert.equal(model.resetCoderOptions("encoders", "h264", "openh264"), true);
  assert.deepEqual(model.snapshot(), {
    encoders: {
      h264: {
        preferred: "openh264",
        coders: {
          h264_qsv: { preset: "fast" },
        },
      },
    },
  });
});

test("setting an option to null and resetting all options clean empty containers", () => {
  const model = new FFmpegUserDataModel({
    encoders: {
      h264: {
        preferred: "openh264",
        coders: {
          openh264: { complexity: 2 },
        },
      },
      vp9: {
        preferred: "software",
        coders: {
          software: { quality: "realtime" },
        },
      },
    },
    decoders: {
      vp8: {
        coders: {
          software: { threads: 2 },
        },
      },
    },
    supportHw: false,
  });

  assert.equal(
    model.setCoderOption("encoders", "h264", "openh264", "complexity", null),
    true,
  );
  assert.equal(model.resetAllOptions(), true);
  assert.deepEqual(model.snapshot(), {
    encoders: {
      h264: { preferred: "openh264" },
      vp9: { preferred: "software" },
    },
    supportHw: false,
  });
  assert.equal(model.clear(), true);
  assert.deepEqual(model.snapshot(), {});
});

test("hardware acceleration follows the native top-level supportHw key", () => {
  const model = new FFmpegUserDataModel();
  assert.equal(model.supportHw, true);
  assert.equal(model.setSupportHw(false), true);
  assert.equal(model.supportHw, false);
  assert.deepEqual(model.snapshot(), { supportHw: false });
});

test("OpenH264 is hidden on macOS and exposes native loading states", () => {
  const model = new OpenH264Runtime({
    platform: "macos",
    enabled: false,
    state: OPENH264_LOAD_STATES.failed,
    error: "download failed",
  });
  assert.deepEqual(model.snapshot(), {
    visible: false,
    enabled: false,
    state: "failed",
    error: "download failed",
    loading: false,
    loaded: false,
    failed: true,
    showStatus: false,
  });

  const windows = new OpenH264Runtime({ platform: "windows" });
  assert.equal(windows.visible, true);
  assert.equal(windows.setLoadState(OPENH264_LOAD_STATES.loading), true);
  assert.equal(windows.snapshot().showStatus, true);
  assert.equal(windows.setLoadState(OPENH264_LOAD_STATES.loaded), true);
  assert.deepEqual(windows.snapshot(), {
    visible: true,
    enabled: true,
    state: "loaded",
    error: "",
    loading: false,
    loaded: true,
    failed: false,
    showStatus: false,
  });
});

test("codec MIME mapping covers AV1 H264 VP9 VP8 and case variants", () => {
  assert.equal(codecFromMimeType("video/AV01"), "av1");
  assert.equal(codecFromMimeType("video/avc1.42E01E"), "h264");
  assert.equal(codecFromMimeType("video/H264"), "h264");
  assert.equal(codecFromMimeType("video/vp09.00.10.08"), "vp9");
  assert.equal(codecFromMimeType("video/vp8"), "vp8");
  assert.equal(codecFromMimeType("audio/opus"), "");
});

test("runtime capability detection combines RTP and WebCodecs support", async () => {
  const observed = [];
  const scope = {
    RTCRtpSender: {
      getCapabilities(kind) {
        observed.push(`sender:${kind}`);
        return {
          codecs: [
            { mimeType: "video/AV1" },
            { mimeType: "video/H264" },
          ],
        };
      },
    },
    RTCRtpReceiver: {
      getCapabilities(kind) {
        observed.push(`receiver:${kind}`);
        return {
          codecs: [
            { mimeType: "video/VP09" },
            { mimeType: "video/H264" },
          ],
        };
      },
    },
    VideoEncoder: {
      async isConfigSupported(config) {
        return {
          supported: config.codec.startsWith("avc1") || config.codec === "vp8",
          config,
        };
      },
    },
    VideoDecoder: {
      async isConfigSupported(config) {
        return {
          supported: config.codec.startsWith("vp09") || config.codec === "avc1.42E01E",
          config,
        };
      },
    },
  };

  const result = await detectVideoRuntimeCapabilities(scope);
  assert.equal(result.status, VIDEO_CAPABILITY_STATES.ready);
  assert.deepEqual(observed, ["sender:video", "receiver:video"]);
  assert.deepEqual(result.encoders, {
    av1: true,
    h264: true,
    vp9: false,
    vp8: true,
  });
  assert.deepEqual(result.decoders, {
    av1: false,
    h264: true,
    vp9: true,
    vp8: false,
  });
  assert.equal(result.webCodecsEncoders.vp8, true);
  assert.equal(result.rtpEncoders.av1, true);
});

test("a rejected WebCodecs codec keeps other codecs and reports its source error", async () => {
  const scope = {
    RTCRtpSender: {
      getCapabilities() {
        return {
          codecs: [{ mimeType: "video/VP8" }],
        };
      },
    },
    RTCRtpReceiver: {
      getCapabilities() {
        return {
          codecs: [{ mimeType: "video/H264" }],
        };
      },
    },
    VideoEncoder: {
      async isConfigSupported(config) {
        if (config.codec.startsWith("avc1")) {
          throw new Error("encoder configuration rejected");
        }
        return {
          supported: config.codec.startsWith("av01") || config.codec === "vp8",
          config,
        };
      },
    },
    VideoDecoder: {
      async isConfigSupported(config) {
        if (config.codec.startsWith("vp09")) {
          throw new Error("decoder configuration rejected");
        }
        return {
          supported: config.codec === "avc1.42E01E" || config.codec === "vp8",
          config,
        };
      },
    },
  };

  const result = await detectVideoRuntimeCapabilities(scope);
  assert.equal(result.status, VIDEO_CAPABILITY_STATES.ready);
  assert.deepEqual(result.encoders, {
    av1: true,
    h264: false,
    vp9: false,
    vp8: true,
  });
  assert.deepEqual(result.decoders, {
    av1: false,
    h264: true,
    vp9: false,
    vp8: true,
  });
  assert.deepEqual(result.webCodecsEncoders, {
    av1: true,
    h264: false,
    vp9: false,
    vp8: true,
  });
  assert.deepEqual(result.webCodecsDecoders, {
    av1: false,
    h264: true,
    vp9: false,
    vp8: true,
  });
  assert.deepEqual(result.sourceErrors, [
    {
      source: "VideoEncoder",
      message: "h264: encoder configuration rejected",
    },
    {
      source: "VideoDecoder",
      message: "vp9: decoder configuration rejected",
    },
  ]);
});

test("capability detection stays failed when every WebCodecs probe rejects", async () => {
  const rejectingCoder = {
    async isConfigSupported(config) {
      throw new Error(`rejected ${config.codec}`);
    },
  };
  const result = await detectVideoRuntimeCapabilities({
    VideoEncoder: rejectingCoder,
    VideoDecoder: rejectingCoder,
  });

  assert.equal(result.status, VIDEO_CAPABILITY_STATES.failed);
  assert.match(result.error, /No browser video capability API/);
  assert.deepEqual(result.encoders, {
    av1: false,
    h264: false,
    vp9: false,
    vp8: false,
  });
  assert.deepEqual(result.decoders, {
    av1: false,
    h264: false,
    vp9: false,
    vp8: false,
  });
  assert.equal(result.sourceErrors.length, 8);
  assert.deepEqual(
    result.sourceErrors.map(item => item.source),
    [
      "VideoEncoder",
      "VideoEncoder",
      "VideoEncoder",
      "VideoEncoder",
      "VideoDecoder",
      "VideoDecoder",
      "VideoDecoder",
      "VideoDecoder",
    ],
  );
  assert.deepEqual(
    result.sourceErrors.map(item => item.message),
    [
      "av1: rejected av01.0.08M.08",
      "h264: rejected avc1.42E01E",
      "vp9: rejected vp09.00.10.08",
      "vp8: rejected vp8",
      "av1: rejected av01.0.08M.08",
      "h264: rejected avc1.42E01E",
      "vp9: rejected vp09.00.10.08",
      "vp8: rejected vp8",
    ],
  );
});

test("capability detection reports loading and explicit failure states", async () => {
  let resolveCapabilities;
  const senderCapabilities = new Promise(resolve => {
    resolveCapabilities = resolve;
  });
  const scope = {
    RTCRtpSender: {
      getCapabilities() {
        return {
          codecs: [{ mimeType: "video/VP8" }],
        };
      },
    },
    VideoEncoder: {
      async isConfigSupported() {
        await senderCapabilities;
        return { supported: true };
      },
    },
  };
  const runtime = new VideoRuntimeModel();
  const loading = runtime.loadCapabilities(scope);
  assert.equal(runtime.capabilities.status, VIDEO_CAPABILITY_STATES.loading);
  resolveCapabilities();
  const loaded = await loading;
  assert.equal(loaded.status, VIDEO_CAPABILITY_STATES.ready);
  assert.equal(loaded.encoders.av1, true);

  const failed = await detectVideoRuntimeCapabilities({}, { inspectWebCodecs: false });
  assert.equal(failed.status, VIDEO_CAPABILITY_STATES.failed);
  assert.match(failed.error, /No browser video capability API/);

  const throwingScope = {
    RTCRtpSender: {
      getCapabilities() {
        throw new Error("sender failed");
      },
    },
  };
  const partialFailure = await detectVideoRuntimeCapabilities(
    throwingScope,
    { inspectWebCodecs: false },
  );
  assert.equal(partialFailure.status, VIDEO_CAPABILITY_STATES.failed);
  assert.equal(partialFailure.sourceErrors[0].source, "RTCRtpSender");
  assert.equal(partialFailure.sourceErrors[0].message, "sender failed");
});

test("catalog filtering removes unsupported codecs and unavailable hardware backends", () => {
  const noHardware = filterCodecCatalogByCapabilities(
    CATALOG,
    capabilities({
      encoderRtp: ["av1", "h264"],
      encoderWebCodecs: ["av1", "h264"],
      decoderRtp: ["h264"],
      decoderWebCodecs: ["h264"],
    }),
    { supportHw: false },
  );
  assert.deepEqual(Object.keys(noHardware.encoders), ["av1", "h264"]);
  assert.deepEqual(Object.keys(noHardware.encoders.av1.coders), ["software"]);
  assert.deepEqual(Object.keys(noHardware.encoders.h264.coders), ["openh264"]);
  assert.equal(noHardware.encoders.av1.preferred, "software");
  assert.deepEqual(Object.keys(noHardware.decoders), ["h264"]);
  assert.deepEqual(Object.keys(noHardware.decoders.h264.coders), ["openh264"]);
  assert.equal(noHardware.decoders.h264.preferred, "openh264");

  const withHardware = filterCodecCatalogByCapabilities(
    CATALOG,
    capabilities({
      encoderRtp: ["av1"],
      encoderWebCodecs: ["av1"],
      decoderRtp: ["av1"],
      decoderWebCodecs: ["av1"],
    }),
    { supportHw: true },
  );
  assert.deepEqual(Object.keys(withHardware.encoders.av1.coders), [
    "av1_nvenc",
    "av1_qsv",
    "software",
  ]);
  assert.equal(withHardware.encoders.av1.preferred, "av1_nvenc");
  assert.deepEqual(Object.keys(withHardware.decoders.av1.coders), [
    "av1_cuvid",
    "av1_qsv",
    "software",
  ]);
});

test("loading or failed capabilities never expose stale coder choices", () => {
  for (const status of [
    VIDEO_CAPABILITY_STATES.loading,
    VIDEO_CAPABILITY_STATES.failed,
  ]) {
    assert.deepEqual(
      filterCodecCatalogByCapabilities(
        CATALOG,
        capabilities({ encoderRtp: ["av1"], decoderRtp: ["av1"], status }),
      ),
      { encoders: {}, decoders: {} },
    );
  }
});

test("advanced codec navigation preserves the native stack and back target", () => {
  const navigation = new VideoSettingsNavigation();
  assert.deepEqual(navigation.snapshot(), {
    depth: 0,
    canGoBack: false,
    current: null,
  });
  assert.equal(navigation.pushAdvanced({
    direction: "encoders",
    codec: "h264",
    coderName: "openh264",
  }), true);
  assert.equal(navigation.pushAdvanced({
    direction: "decoders",
    codec: "av1",
    coderName: "software",
  }), true);
  assert.deepEqual(navigation.snapshot(), {
    depth: 2,
    canGoBack: true,
    current: {
      view: "advanced-codec-settings",
      direction: "decoders",
      codec: "av1",
      coderName: "software",
    },
  });
  assert.deepEqual(navigation.pop(), {
    view: "advanced-codec-settings",
    direction: "decoders",
    codec: "av1",
    coderName: "software",
  });
  assert.equal(navigation.current().direction, "encoders");
  assert.equal(navigation.reset(), true);
  assert.equal(navigation.pop(), null);
});

test("VideoRuntimeModel restores the complete native-shaped state after serialization", () => {
  const model = new VideoRuntimeModel({
    userData: {
      version: 1,
      preferred: {
        encoders: { h264: "openh264" },
      },
      options: {
        encoders: {
          h264: {
            openh264: { profile: "main" },
          },
        },
      },
    },
    openH264: {
      platform: "windows",
      enabled: false,
      state: "loaded",
    },
    capabilities: capabilities({
      encoderRtp: ["h264"],
      decoderRtp: ["h264"],
    }),
  });
  model.ffmpeg.setSupportHw(false);
  model.navigation.pushAdvanced({
    direction: "encoders",
    codec: "h264",
    coderName: "openh264",
  });

  const restored = new VideoRuntimeModel({
    userData: JSON.parse(JSON.stringify(model.ffmpeg)),
    openH264: model.openH264.snapshot(),
    capabilities: model.capabilities,
  });
  assert.deepEqual(restored.ffmpeg.snapshot(), model.ffmpeg.snapshot());
  assert.deepEqual(restored.openH264.snapshot(), model.openH264.snapshot());
  assert.deepEqual(restored.capabilities, model.capabilities);
  assert.deepEqual(restored.ffmpeg.snapshot(), {
    encoders: {
      h264: {
        preferred: "openh264",
        coders: {
          openh264: { profile: "main" },
        },
      },
    },
    supportHw: false,
  });
});
