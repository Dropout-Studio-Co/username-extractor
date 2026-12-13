import { afterEach, describe, expect, it, vi } from "vitest";
import {
    biometricLabel,
    biometricLabelFor,
    detectPlatform,
    isPlatformAuthenticatorAvailable,
    type Platform
} from "../biometric";

const IPHONE_UA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const IPOD_UA =
    "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1";
const IPAD_UA =
    "Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";
const MAC_UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const ANDROID_UA =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const LINUX_UA =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const CROS_UA =
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const WINDOWS_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("detectPlatform", () => {
    it("classifies Sec-CH-UA-Platform tokens", () => {
        expect(detectPlatform("iOS")).toBe("ios");
        expect(detectPlatform('"iOS"')).toBe("ios");
        expect(detectPlatform("macOS")).toBe("macos");
        expect(detectPlatform("Windows")).toBe("windows");
        expect(detectPlatform("Android")).toBe("android");
        expect(detectPlatform("Linux")).toBe("linux");
        expect(detectPlatform("Chrome OS")).toBe("linux");
    });

    it("classifies full User-Agent strings", () => {
        expect(detectPlatform(IPHONE_UA)).toBe("ios");
        expect(detectPlatform(IPOD_UA)).toBe("ios");
        expect(detectPlatform(IPAD_UA)).toBe("macos");
        expect(detectPlatform(MAC_UA)).toBe("macos");
        expect(detectPlatform(ANDROID_UA)).toBe("android");
        expect(detectPlatform(LINUX_UA)).toBe("linux");
        expect(detectPlatform(CROS_UA)).toBe("linux");
        expect(detectPlatform(WINDOWS_UA)).toBe("windows");
    });

    it("resolves iPhone before the macOS substring it carries", () => {
        expect(detectPlatform(IPHONE_UA)).toBe("ios");
        expect(detectPlatform(IPOD_UA)).toBe("ios");
        expect(detectPlatform(MAC_UA)).toBe("macos");
    });

    it("resolves Android before the Linux substring it carries", () => {
        expect(detectPlatform(ANDROID_UA)).toBe("android");
        expect(detectPlatform(LINUX_UA)).toBe("linux");
    });

    it("falls back to navigator.userAgent when the hint is empty or unknown", () => {
        vi.stubGlobal("navigator", { userAgent: IPHONE_UA });
        expect(detectPlatform("")).toBe("ios");
        expect(detectPlatform(null)).toBe("ios");
        expect(detectPlatform(undefined)).toBe("ios");
        expect(detectPlatform()).toBe("ios");
        expect(detectPlatform("Unknown")).toBe("ios");

        vi.stubGlobal("navigator", { userAgent: ANDROID_UA });
        expect(detectPlatform(null)).toBe("android");
    });

    it("returns unknown without a hint or a navigator (SSR)", () => {
        vi.stubGlobal("navigator", undefined);
        expect(detectPlatform()).toBe("unknown");
        expect(detectPlatform(null)).toBe("unknown");
        expect(detectPlatform("")).toBe("unknown");
        expect(detectPlatform("Unknown")).toBe("unknown");
    });
});

describe("biometricLabel", () => {
    it("names the platform biometric for every OS family", () => {
        expect(biometricLabel("ios")).toBe("Face ID");
        expect(biometricLabel("macos")).toBe("Touch ID");
        expect(biometricLabel("windows")).toBe("Windows Hello");
        expect(biometricLabel("android")).toBe("Fingerprint");
        expect(biometricLabel("linux")).toBe("device biometrics");
        expect(biometricLabel("unknown")).toBe("device biometrics");
    });

    it("covers all six Platform values", () => {
        const platforms: Platform[] = ["ios", "macos", "windows", "android", "linux", "unknown"];
        expect(platforms.map((p) => biometricLabel(p))).toEqual([
            "Face ID",
            "Touch ID",
            "Windows Hello",
            "Fingerprint",
            "device biometrics",
            "device biometrics"
        ]);
    });
});

describe("biometricLabelFor", () => {
    it("labels directly from a server hint", () => {
        expect(biometricLabelFor("iOS")).toBe("Face ID");
        expect(biometricLabelFor("macOS")).toBe("Touch ID");
        expect(biometricLabelFor("Windows")).toBe("Windows Hello");
        expect(biometricLabelFor("Android")).toBe("Fingerprint");
        expect(biometricLabelFor("Linux")).toBe("device biometrics");
        expect(biometricLabelFor(IPAD_UA)).toBe("Touch ID");
    });

    it("labels from navigator.userAgent when the hint is absent", () => {
        vi.stubGlobal("navigator", { userAgent: MAC_UA });
        expect(biometricLabelFor(null)).toBe("Touch ID");
    });

    it("falls back to generic device biometrics during SSR", () => {
        vi.stubGlobal("navigator", undefined);
        expect(biometricLabelFor(null)).toBe("device biometrics");
    });
});

describe("isPlatformAuthenticatorAvailable", () => {
    it("is false without a window (SSR)", async () => {
        vi.stubGlobal("window", undefined);
        await expect(isPlatformAuthenticatorAvailable()).resolves.toBe(false);
    });

    it("is false when PublicKeyCredential is missing", async () => {
        vi.stubGlobal("window", {});
        await expect(isPlatformAuthenticatorAvailable()).resolves.toBe(false);
    });

    it("resolves the UVPAA answer", async () => {
        vi.stubGlobal("window", {
            PublicKeyCredential: { isUserVerifyingPlatformAuthenticatorAvailable: async () => true }
        });
        await expect(isPlatformAuthenticatorAvailable()).resolves.toBe(true);

        vi.stubGlobal("window", {
            PublicKeyCredential: { isUserVerifyingPlatformAuthenticatorAvailable: async () => false }
        });
        await expect(isPlatformAuthenticatorAvailable()).resolves.toBe(false);
    });

    it("fails closed when the UVPAA probe rejects", async () => {
        vi.stubGlobal("window", {
            PublicKeyCredential: {
                isUserVerifyingPlatformAuthenticatorAvailable: async () => {
                    throw new Error("probe unavailable");
                }
            }
        });
        await expect(isPlatformAuthenticatorAvailable()).resolves.toBe(false);
    });
});
