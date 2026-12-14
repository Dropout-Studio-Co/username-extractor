import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contract for the DS 4.0.0 migration (PR 1).
 *
 * The legacy `$lib/ds` barrel and its ink-ramp CSS variables are gone from the
 * 4.0.0 surface, so no app file may depend on them: canonical controls come from
 * the stock shadcn-svelte primitives (`$lib/components/ui/*`), Dropout language
 * from `$lib/ds/signature`, and `cn` from `$lib/ds/utils`. The vendored tree is
 * the synced canonical `ds-design-system@4.0.0` 11-file tree (`src/lib/ds` plus
 * `vendor/ds-design-system/manifest.json`), owned by `dropout-ds-sync --apply .`,
 * so its own legacy names (if any survive upstream) are out of scope here.
 */

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const VENDORED_DS = join(SRC, "lib", "ds");
const UI = join(SRC, "lib", "components", "ui");
const SCANNABLE = /\.(svelte|ts|js|css)$/;

function walk(dir: string, found: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (path === VENDORED_DS || entry.name === "node_modules") continue;
        if (entry.isDirectory()) walk(path, found);
        else if (SCANNABLE.test(entry.name)) found.push(path);
    }
    return found;
}

const files = walk(SRC);

function offenders(pattern: RegExp): string[] {
    return files
        .filter((file) => {
            if (file === join(SRC, "lib", "__tests__", "ds-migration.test.ts")) return false;
            return pattern.test(readFileSync(file, "utf8"));
        })
        .map((file) => relative(ROOT, file));
}

describe("DS 4.0.0 migration contract", () => {
    it("imports no legacy $lib/ds barrel outside the vendored design system", () => {
        expect(offenders(/from\s+["']\$lib\/ds["']/)).toEqual([]);
    });

    it("references no removed ink-ramp variables outside the vendored design system", () => {
        expect(offenders(/-{2}color-ink-/)).toEqual([]);
    });

    it("ships the unmodified stock input, select and separator primitives", () => {
        const missing = ["input", "select", "separator"].filter((name) => !existsSync(join(UI, name, "index.ts")));
        expect(missing).toEqual([]);
    });

    it("drops the obsolete DS contract test script from package.json and CI", () => {
        const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
            scripts?: Record<string, string>;
        };
        const ci = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
        expect(Object.hasOwn(pkg.scripts ?? {}, "test:ds")).toBe(false);
        expect(ci).not.toContain("test:ds");
    });
});

describe("DS 4.0.0 stylesheet wiring", () => {
    const appCss = readFileSync(join(SRC, "app.css"), "utf8");
    const imports = [...appCss.matchAll(/@import\s+["'](.+?)["'];/g)]
        .map((match) => match[1])
        .filter((specifier): specifier is string => specifier !== undefined);

    it("imports the 4.0.0 theme stylesheet before the brand stylesheet", () => {
        const theme = imports.indexOf("./lib/ds/styles/theme.css");
        const brand = imports.indexOf("./lib/ds/styles/brand.css");
        expect(theme).toBeGreaterThanOrEqual(0);
        expect(brand).toBeGreaterThan(theme);
    });

    it("imports the animations stylesheet after the brand stylesheet", () => {
        const brand = imports.indexOf("./lib/ds/styles/brand.css");
        const animations = imports.indexOf("./lib/ds/styles/animations.css");
        expect(animations).toBeGreaterThanOrEqual(0);
        expect(animations).toBeGreaterThan(brand);
    });

    it("imports no retired tokens stylesheet", () => {
        expect(imports.filter((specifier) => /tokens\.css$/.test(specifier))).toEqual([]);
    });

    it("pins the vendored design system manifest to 4.0.0", () => {
        const manifest = JSON.parse(
            readFileSync(join(ROOT, "vendor", "ds-design-system", "manifest.json"), "utf8")
        ) as { dsVersion: string; fileCount: number };
        expect(manifest.dsVersion).toBe("4.0.0");
        expect(manifest.fileCount).toBe(11);
    });

    it("reverts the DS focus inversion to inherited surface colors, not a layer rollback", () => {
        const declarations = appCss.replace(/\/\*[\s\S]*?\*\//g, "");
        expect(declarations).not.toContain("revert-layer");
        expect(declarations).toMatch(/background-color: transparent;\s+color: inherit;/);
    });

    it("keeps the stock field text override after the DS focus reset", () => {
        const focusReset = appCss.indexOf('[role="switch"]');
        const fieldText = appCss.indexOf('[data-slot="select-trigger"]:focus-visible');
        expect(focusReset).toBeGreaterThanOrEqual(0);
        expect(fieldText).toBeGreaterThan(focusReset);
    });
});
